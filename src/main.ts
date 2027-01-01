import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
  Module,
  Param,
  Query,
  Req,
  Injectable,
  ExecutionContext,
  BadRequestException,
  UnauthorizedException,
  ValidationPipe,
  Header,
  ServiceUnavailableException,
  ConflictException,
} from "@nestjs/common";
import { static as files, Request, Response, NextFunction } from "express";
import { compare, hashSync } from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID, randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { Worker } from "node:worker_threads";
import {
  collectDefaultMetrics,
  register,
  Histogram,
  Counter,
} from "prom-client";
import { init, db, Ledger, Revocation } from "./store";
import { Command, Login, PreviewInput, ScoreInput, LightInput } from "./show";
import {
  score,
  model,
  analyse,
  preview,
  options,
  staticPlacements,
  caretaker,
  probability,
  validateScore,
  identity,
} from "./stage";
const node = process.env.INSTANCE_ID || hostname(),
  release = process.env.RELEASE_ID || "local";
const secret = process.env.JWT_SECRET || randomBytes(48).toString("hex");
if (process.env.DATABASE_URL && (!process.env.JWT_SECRET || secret.length < 32))
  throw Error("Set a shared signing key");
const credentials = new Map(
  ["director", "operator", "critic"].map((role) => {
    const pass = process.env[role.toUpperCase() + "_PASSWORD"];
    if (process.env.DATABASE_URL && !pass)
      throw Error("Configure role passwords");
    return [role, hashSync(pass || role + "-local", 10)];
  }),
);
const auth = { issuer: "parallax", audience: "console" };
const latency = new Histogram({
  name: "parallax_http_seconds",
  help: "HTTP latency",
  labelNames: ["method", "status", "instance"],
  buckets: [0.005, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
});
const requests = new Counter({
  name: "parallax_http_requests_total",
  help: "Completed HTTP requests",
  labelNames: ["method", "class", "instance"],
});
collectDefaultMetrics();
type AuthReq = Request & {
  actor: string;
  jti: string;
  exp: number;
  requestId: string;
};
@Injectable()
class Session {
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthReq>();
    try {
      const payload = jwt.verify(
        (req.headers.authorization || "").replace(/^Bearer /, ""),
        secret,
        { ...auth, algorithms: ["HS256"] },
      ) as jwt.JwtPayload;
      if (
        !payload.sub ||
        !credentials.has(payload.sub) ||
        !payload.jti ||
        !payload.exp
      )
        throw Error("Invalid token");
      req.actor = payload.sub;
      req.jti = payload.jti;
      req.exp = payload.exp;
    } catch {
      throw new UnauthorizedException("Session invalid or expired");
    }
    let revoked;
    try {
      revoked = await db.getRepository(Revocation).findOneBy({ id: req.jti });
    } catch {
      throw new ServiceUnavailableException(
        "Authoritative database unavailable",
      );
    }
    if (revoked) throw new UnauthorizedException("Session signed out");
    if (req.params.id && !/^[a-z0-9-]{1,40}$/.test(String(req.params.id)))
      throw new BadRequestException("Invalid show");
    return true;
  }
}
function version(at?: string) {
  if (at === undefined) return undefined;
  if (!/^\d+$/.test(at)) throw new BadRequestException("Invalid version");
  return Number(at);
}
function bool(s?: string) {
  return s === "true" || s === "1";
}
let active = 0;
function calculate(input: any): Promise<any> {
  if (active >= 4)
    throw new ServiceUnavailableException(
      "Calculation desks are busy; retry shortly",
    );
  active++;
  return new Promise((resolve, reject) => {
    const w = new Worker(join(__dirname, "worker.js"), {
      workerData: input,
      resourceLimits: { maxOldGenerationSizeMb: 512 },
    });
    let done = false;
    const timer = setTimeout(
      () =>
        finish(
          new ServiceUnavailableException(
            "Calculation exceeded its time budget",
          ),
        ),
      120000,
    );
    function finish(err?: any, result?: any) {
      if (done) return;
      done = true;
      active--;
      clearTimeout(timer);
      void w.terminate();
      if (err) reject(err);
      else resolve(result);
    }
    w.once("message", (msg) =>
      msg.error
        ? finish(new BadRequestException(msg.error))
        : finish(undefined, msg.result),
    );
    w.once("error", (e) => finish(new ServiceUnavailableException(e.message)));
    w.once("exit", (code) => {
      if (!done)
        finish(new ServiceUnavailableException("Calculation exited " + code));
    });
  });
}
@Controller()
class Public {
  @Get("health") async health() {
    try {
      await db.query("SELECT 1");
      return {
        ok: true,
        node,
        release,
        score: identity(score),
        model: identity(model),
      };
    } catch {
      throw new ServiceUnavailableException(
        "Authoritative database unavailable",
      );
    }
  }
  @Get("metrics")
  @Header("Content-Type", "text/plain; version=0.0.4")
  metrics() {
    return register.metrics();
  }
  @Post("login") async login(@Body() input: Login) {
    if (!(await compare(input.password, credentials.get(input.name)!)))
      throw new UnauthorizedException("Invalid credentials");
    return {
      role: input.name,
      token: jwt.sign({}, secret, {
        ...auth,
        subject: input.name,
        jwtid: randomUUID(),
        expiresIn: Number(process.env.SESSION_SECONDS || 2700),
      }),
    };
  }
}
@Controller("api")
@UseGuards(Session)
class ConsoleApi {
  constructor(private readonly ledger: Ledger) {}
  @Post("logout") async logout(@Req() req: AuthReq) {
    await db
      .getRepository(Revocation)
      .upsert(
        { id: req.jti, expires: new Date(req.exp * 1000).toISOString() },
        ["id"],
      );
    return { ok: true };
  }
  @Get("score") score() {
    return { ...score, model };
  }
  @Get("caretaker") caretaker() {
    return caretaker();
  }
  @Get("lighting") lighting() {
    return JSON.parse(readFileSync("evidence/lighting.json", "utf8"));
  }
  @Post("predict") predict(@Body() input: LightInput) {
    if (input.contrast > 100 || input.focus > 100 || input.haze > 25)
      throw new BadRequestException("Feature out of range");
    return { p: probability(input), modelId: identity(model) };
  }
  @Post("score/validate") validate(
    @Body() input: ScoreInput,
    @Query("certificate") certificate?: string,
  ) {
    return calculate({
      operation: "validate",
      sc: input.score,
      m: model,
      certificate: bool(certificate),
    });
  }
  @Post("score/concession") concession(@Body() input: ScoreInput) {
    const errors = validateScore(input.score);
    if (errors.length) throw new BadRequestException(errors);
    return calculate({ operation: "proposal", sc: input.score, m: model });
  }
  @Get("show/:id/plan") async plan(
    @Param("id") id: string,
    @Query("at") at?: string,
    @Query("certificate") certificate?: string,
  ) {
    const s = await this.ledger.read(id, version(at));
    return calculate({
      operation: "plan",
      state: s,
      sc: s.score,
      m: s.model,
      certificate: bool(certificate),
    });
  }
  @Get("show/:id/analysis") async analysis(
    @Param("id") id: string,
    @Query("at") at?: string,
  ) {
    const s = await this.ledger.read(id, version(at));
    return {
      ...analyse(s, s.score),
      targets: options(s, s.score),
      placements: staticPlacements(s.score).map((p) => ({
        tick: p.tick,
        sets: p.sets,
        assignments: p.assignments,
        occupiedSets: p.occupiedSets,
        labelledAssignments: p.labelledAssignments,
      })),
    };
  }
  @Post("show/:id/check") async check(
    @Param("id") id: string,
    @Body() input: PreviewInput,
    @Query("at") at?: string,
  ) {
    const s = await this.ledger.read(id, version(at));
    if (input.stall === null)
      throw new BadRequestException("Outcome must be an integer");
    const result = preview(
      s,
      input.target,
      input.stall ?? -1,
      s.score,
      s.model,
    );
    return {
      ...result,
      frame: result.ok ? result.next : null,
      version: s.version,
    };
  }
  @Post("show/:id/draft") draft(
    @Param("id") id: string,
    @Body() input: ScoreInput,
    @Req() req: AuthReq,
  ) {
    return this.ledger.draft(id, input.score, req.actor);
  }
  @Get("show/:id") state(@Param("id") id: string, @Query("at") at?: string) {
    return this.ledger.read(id, version(at));
  }
  @Get("show/:id/events") events(@Param("id") id: string) {
    return this.ledger.events(id);
  }
  @Post("show/:id") command(
    @Param("id") id: string,
    @Body() c: Command,
    @Req() req: AuthReq,
  ) {
    return this.ledger.apply(id, c, req.actor, req.requestId);
  }
}
@Module({ controllers: [Public, ConsoleApi], providers: [Session, Ledger] })
class App {}
async function main() {
  await init();
  const app = await NestFactory.create(App);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.use((req: AuthReq, res: Response, next: NextFunction) => {
    const requestId = randomUUID(),
      stop = latency.startTimer();
    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    res.setHeader("X-Node", node);
    res.setHeader("X-Release", release);
    res.on("finish", () => {
      const seconds = stop({
        method: req.method,
        status: String(res.statusCode),
        instance: node,
      });
      requests.inc({
        method: req.method,
        class: Math.floor(res.statusCode / 100) + "xx",
        instance: node,
      });
      if (req.path !== "/metrics")
        console.log(
          JSON.stringify({
            requestId,
            node,
            method: req.method,
            path: req.path,
            status: res.statusCode,
            seconds,
          }),
        );
    });
    next();
  });
  app.use(files("public"));
  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || "127.0.0.1",
  );
}
void main();
