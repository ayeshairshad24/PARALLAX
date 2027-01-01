import {
  DataSource,
  Entity,
  Column,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Index,
  MigrationInterface,
  QueryRunner,
} from "typeorm";
import {
  Injectable,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { createClient } from "redis";
import {
  Command,
  State,
  decide,
  opening,
  view,
  hydrate,
  roleFor,
  validateCommand,
} from "./show";
import { score, model, identity, propose, Score, validateScore } from "./stage";
import { Counter } from "prom-client";
@Entity()
export class Show {
  @PrimaryColumn() id!: string;
  @Column("simple-json") state!: State;
  @Column({ type: "integer", default: 0 }) version!: number;
}
@Entity()
@Index("decision_show_version", ["show", "version"], { unique: true })
@Index("decision_show_actor_key", ["show", "actor", "key"], { unique: true })
export class Decision {
  @PrimaryGeneratedColumn() seq!: number;
  @Column() show!: string;
  @Column() version!: number;
  @Column() actor!: string;
  @Column() key!: string;
  @Column("simple-json") command!: Command;
  @Column("simple-json") snapshot!: State;
  @Column("simple-json", { nullable: true }) response!: any;
  @Column({ default: "legacy" }) scoreId!: string;
  @Column({ default: "legacy" }) modelId!: string;
  @Column({ default: "legacy" }) requestId!: string;
  @Column() at!: string;
}
@Entity()
export class Revocation {
  @PrimaryColumn() id!: string;
  @Column() expires!: string;
}
export class UpgradeJournal1700000000000 implements MigrationInterface {
  name = "UpgradeJournal1700000000000";
  async up(q: QueryRunner) {
    await q.query(
      "CREATE TABLE IF NOT EXISTS show (id varchar PRIMARY KEY, state text NOT NULL)",
    );
    await q.query(
      'CREATE TABLE IF NOT EXISTS decision (seq serial PRIMARY KEY, show varchar NOT NULL REFERENCES show(id), version integer NOT NULL, actor varchar NOT NULL, key varchar NOT NULL, command text NOT NULL, snapshot text NOT NULL, "at" varchar NOT NULL, UNIQUE(show,version), UNIQUE(show,key))',
    );
    await q.query(
      "ALTER TABLE show ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 0",
    );
    await q.query(
      "UPDATE show SET version=(state::jsonb->>'version')::integer",
    );
    await q.query(
      "ALTER TABLE decision ADD COLUMN IF NOT EXISTS response text, ADD COLUMN IF NOT EXISTS \"scoreId\" varchar NOT NULL DEFAULT 'legacy', ADD COLUMN IF NOT EXISTS \"modelId\" varchar NOT NULL DEFAULT 'legacy', ADD COLUMN IF NOT EXISTS \"requestId\" varchar NOT NULL DEFAULT 'legacy'",
    );
    await q.query(
      "UPDATE decision SET response=snapshot WHERE response IS NULL",
    );
    await q.query(
      "ALTER TABLE decision DROP CONSTRAINT IF EXISTS decision_show_key_key",
    );
    await q.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS decision_show_version ON decision(show,version)",
    );
    await q.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS decision_show_actor_key ON decision(show,actor,key)",
    );
    await q.query(
      "CREATE TABLE IF NOT EXISTS revocation (id varchar PRIMARY KEY, expires varchar NOT NULL)",
    );
    await q.query(
      "ALTER TABLE decision ADD CONSTRAINT decision_positive_version CHECK (version>0)",
    );
    await q.query(
      "ALTER TABLE show ADD CONSTRAINT show_nonnegative_version CHECK (version>=0)",
    );
    await q.query(
      "CREATE OR REPLACE FUNCTION parallax_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Historical decisions are immutable'; END $$",
    );
    await q.query(
      "CREATE TRIGGER parallax_decision_immutable BEFORE UPDATE OR DELETE ON decision FOR EACH ROW EXECUTE FUNCTION parallax_immutable()",
    );
  }
  async down(q: QueryRunner) {
    await q.query(
      "DROP TRIGGER IF EXISTS parallax_decision_immutable ON decision",
    );
    await q.query("DROP FUNCTION IF EXISTS parallax_immutable()");
    await q.query(
      "ALTER TABLE decision DROP CONSTRAINT IF EXISTS decision_positive_version",
    );
    await q.query(
      "ALTER TABLE show DROP CONSTRAINT IF EXISTS show_nonnegative_version",
    );
  }
}
export const url = process.env.DATABASE_URL;
export const db = new DataSource(
  url
    ? {
        type: "postgres",
        url,
        entities: [Show, Decision, Revocation],
        migrations: [UpgradeJournal1700000000000],
        synchronize: false,
        extra: { max: 20 },
      }
    : {
        type: "sqljs",
        location: process.env.DB_FILE || "parallax.sqlite",
        autoSave: true,
        entities: [Show, Decision, Revocation],
        synchronize: true,
      },
);
const hits = new Counter({
  name: "parallax_cache_reads_total",
  help: "Versioned cache activity",
  labelNames: ["result"],
});
const commits = new Counter({
  name: "parallax_decisions_total",
  help: "New accepted decisions",
  labelNames: ["action"],
});
const cache = process.env.REDIS_URL
  ? createClient({
      url: process.env.REDIS_URL,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: 1000,
        reconnectStrategy: (retries) =>
          Math.min(100 * Math.max(1, retries), 2000),
      },
    })
  : null;
cache?.on("error", () =>
  console.warn(JSON.stringify({ event: "redis_unavailable" })),
);
export async function init() {
  await db.initialize();
  if (url) {
    const runner = db.createQueryRunner();
    await runner.connect();
    try {
      await runner.query("SELECT pg_advisory_lock(210134807)");
      await db.runMigrations();
    } finally {
      await runner.query("SELECT pg_advisory_unlock(210134807)");
      await runner.release();
    }
  }
  if (cache)
    void cache.connect().catch(() => console.warn("Cache unavailable"));
}
function stable(x: any): any {
  if (Array.isArray(x)) return x.map(stable);
  if (x && typeof x === "object")
    return Object.fromEntries(
      Object.keys(x)
        .sort()
        .filter((k) => x[k] !== undefined)
        .map((k) => [k, stable(x[k])]),
    );
  return x;
}
const canonical = (x: any) => JSON.stringify(stable(x));
const cacheKey = (id: string, v: number) => "parallax:v2:" + id + ":" + v;
@Injectable()
export class Ledger {
  private tail = Promise.resolve();
  async events(id: string) {
    return db
      .getRepository(Decision)
      .find({ where: { show: id }, order: { version: "ASC" } });
  }
  async read(id: string, cut?: number) {
    const repo = db.getRepository(Show);
    // Authoritative version checked on every read. Immutable versioned keys avoid stale latest reads and history contamination.
    const head = await repo.findOne({
      where: { id },
      select: { id: true, version: true },
    });
    const latest = head?.version ?? 0,
      v = cut ?? latest;
    if (!Number.isInteger(v) || v < 0 || v > latest)
      throw new BadRequestException("Unknown show version");
    const k = cacheKey(id, v);
    // Version zero is never cached since a new custom score may be accepted at version 1.
    if (v > 0 && cache?.isReady) {
      const cached = await cache.get(k).catch(() => null);
      if (cached) {
        hits.inc({ result: "hit" });
        return JSON.parse(cached);
      }
    }
    hits.inc({ result: cache?.isReady ? "miss" : "fallback" });
    let state: State;
    if (v === 0) {
      const first = await db
        .getRepository(Decision)
        .findOneBy({ show: id, version: 1 });
      const draft = await repo.findOneBy({ id });
      state = first
        ? opening(
            first.snapshot.score ?? score,
            first.snapshot.model ?? model,
            first.snapshot.parent,
          )
        : draft
          ? hydrate(draft.state)
          : opening();
    } else {
      const row = await db
        .getRepository(Decision)
        .findOneBy({ show: id, version: v });
      if (!row) throw new ConflictException("Journal version missing");
      state = hydrate(row.snapshot);
    }
    const data = view(state);
    if (v > 0 && cache?.isReady)
      await cache.set(k, JSON.stringify(data), { EX: 60 }).catch(() => null);
    return data;
  }
  async draft(id: string, sc: Score, actor: string) {
    if (actor !== "director")
      throw new ForbiddenException(
        "Only the director can create a private draft",
      );
    const errors = validateScore(sc);
    if (errors.length) throw new BadRequestException(errors);
    const run = () =>
      db.transaction(async (manager) => {
        if (url)
          await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            id,
          ]);
        const repo = manager.getRepository(Show);
        if (await repo.findOneBy({ id }))
          throw new ConflictException("Show already exists");
        const state = opening(sc);
        await repo.save(repo.create({ id, state, version: 0 }));
        return view(state);
      });
    const op = url ? run() : this.tail.then(run);
    if (!url)
      this.tail = op.then(
        () => {},
        () => {},
      );
    return op;
  }
  async apply(id: string, c: Command, actor: string, requestId = "local") {
    validateCommand(c);
    if (roleFor(c.action) !== actor)
      throw new ForbiddenException("This desk cannot perform this action");
    const run = () =>
      db.transaction(async (manager) => {
        const repo = manager.getRepository(Show),
          journal = manager.getRepository(Decision);
        if (url) {
          await manager.query("SET LOCAL lock_timeout='5s'");
          await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
            id,
          ]);
        }
        let row = await repo.findOne({
          where: { id },
          ...(url ? { lock: { mode: "pessimistic_write" as const } } : {}),
        });
        const prev = await journal.findOneBy({ show: id, actor, key: c.key });
        if (prev) {
          if (canonical(prev.command) !== canonical(c))
            throw new ConflictException(
              "Command key already has different meaning",
            );
          return {
            state: prev.response?.masks ? prev.response : view(prev.snapshot),
            accepted: false,
          };
        }
        if (
          row &&
          row.version === 0 &&
          c.score &&
          identity(c.score) !== hydrate(row.state).scoreId
        )
          throw new ConflictException(
            "Private draft is immutable; create a new show",
          );
        if (!row) row = repo.create({ id, state: opening(), version: 0 });
        if (c.version !== row.version)
          throw new ConflictException("Version conflict");
        if (c.parent) {
          if (c.parent === id)
            throw new BadRequestException("Revision requires a new show");
          const parent = await repo.findOneBy({ id: c.parent });
          if (!parent) throw new BadRequestException("Unknown parent show");
          const old = hydrate(parent.state).score;
          const proposed = c.score!;
          if (
            canonical({ ...old, cues: [] }) !==
              canonical({ ...proposed, cues: [] }) ||
            canonical(old.cues.map((x) => x.tick)) !==
              canonical(proposed.cues.map((x) => x.tick))
          )
            throw new BadRequestException(
              "A revision may only toggle existing cue pixels",
            );
        }
        if (c.action === "publish") {
          const entries = await journal.find({
            where: { show: id },
            order: { version: "ASC" },
          });
          const current = hydrate(row.state);
          let replay = opening(current.score, current.model, current.parent);
          for (const e of entries) {
            replay = decide(replay, e.command, e.actor);
            if (canonical(replay) !== canonical(hydrate(e.snapshot)))
              throw new ConflictException(
                "Journal divergence at version " + e.version,
              );
          }
          if (canonical(replay) !== canonical(current))
            throw new ConflictException(
              "Published state does not match journal",
            );
        }
        row.state = decide(row.state, c, actor);
        row.version = row.state.version;
        const response = view(row.state);
        await repo.save(row);
        await journal.save(
          journal.create({
            show: id,
            version: row.version,
            key: c.key,
            actor,
            command: c,
            snapshot: row.state,
            response,
            at: new Date().toISOString(),
            scoreId: row.state.scoreId,
            modelId: row.state.modelId,
            requestId,
          }),
        );
        return { state: response, accepted: true };
      });
    const op = url ? run() : this.tail.then(run);
    if (!url)
      this.tail = op.then(
        () => {},
        () => {},
      );
    const result = await op;
    if (result.accepted) {
      commits.inc({ action: c.action });
      console.log(
        JSON.stringify({
          event: "accepted_decision",
          requestId,
          show: id,
          version: result.state.version,
          actor,
          action: c.action,
          key: c.key,
          node: process.env.INSTANCE_ID,
        }),
      );
    }
    return result.state;
  }
}
