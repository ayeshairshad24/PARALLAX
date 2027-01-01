const { Client } = require("pg"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const url = process.env.DATABASE_URL;
if (!url) throw Error("Run inside a real PostgreSQL deployment");
const client = () => new Client({ connectionString: url });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const a = client(),
    b = client();
  await Promise.all([a.connect(), b.connect()]);
  const evidence = {
    database: (await a.query("SELECT version()")).rows[0].version,
  };
  try {
    await a.query("BEGIN");
    await a.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["lock-proof"]);
    await b.query("BEGIN");
    await b.query("SET LOCAL lock_timeout='500ms'");
    const start = performance.now();
    let blocked;
    try {
      await b.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        "lock-proof",
      ]);
    } catch (e) {
      blocked = { code: e.code, ms: performance.now() - start };
    }
    assert.equal(blocked.code, "55P03");
    await b.query("ROLLBACK");
    await b.query("BEGIN");
    const unrelated = performance.now();
    await b.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "unrelated-show",
    ]);
    evidence.lock = {
      blocked,
      unrelatedMs: performance.now() - unrelated,
      scope: "transaction, show id before row lock",
    };
    await b.query("ROLLBACK");
    await a.query("ROLLBACK");
    await a.query("BEGIN");
    const id = "index-proof-" + Date.now();
    await a.query("INSERT INTO show(id,state,version) VALUES($1,$2,10000)", [
      id,
      '{"version":10000}',
    ]);
    await a.query(
      `INSERT INTO decision(show,version,actor,key,command,snapshot,"at","scoreId","modelId","requestId",response) SELECT $1,i,'director','synthetic-'||i,'{}','{}',now()::text,'test','test','test','{}' FROM generate_series(1,10000) i`,
      [id],
    );
    await a.query("ANALYZE decision");
    const plan = await a.query(
      "EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT * FROM decision WHERE show=$1 AND version BETWEEN 5000 AND 5010 ORDER BY version",
      [id],
    );
    evidence.queryPlan = plan.rows[0]["QUERY PLAN"];
    evidence.syntheticRows = 10000;
    await a.query("ROLLBACK");
    evidence.note =
      "Synthetic rows and benchmark show rolled back; index enables range lookup/order, with additional per-event index writes.";
    fs.mkdirSync("evidence", { recursive: true });
    fs.writeFileSync(
      "evidence/db-evidence.json",
      JSON.stringify(evidence, null, 2),
    );
    console.log(JSON.stringify(evidence, null, 2));
  } finally {
    await a.end();
    await b.end();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
