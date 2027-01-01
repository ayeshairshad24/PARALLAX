import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import {
  IsString,
  Length,
  Matches,
  Min,
  IsOptional,
  IsInt,
  IsIn,
  IsArray,
  IsObject,
  MaxLength,
} from "class-validator";
import {
  Position,
  Score,
  Model,
  score,
  model,
  analyse,
  inspect,
  identity,
  validateScore,
  getPlanner,
  equal,
  openingPosition,
  geometry,
} from "./stage";
export class Login {
  @IsIn(["director", "operator", "critic"]) name!: string;
  @IsString() @Length(8, 120) password!: string;
}
export class Command {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key!: string;
  @IsInt() @Min(0) version!: number;
  @IsIn(["open", "queue", "record", "submit", "publish"]) action!: string;
  @IsOptional() @IsArray() @IsInt({ each: true }) target?: number[];
  @IsOptional() @IsInt() @Min(-1) stall?: number;
  @IsOptional() @IsObject() score?: Score;
  @IsOptional() @Matches(/^[a-z0-9-]{1,40}$/) parent?: string;
  @IsOptional() @IsString() @MaxLength(200) evidence?: string;
}
export class PreviewInput {
  @IsArray() @IsInt({ each: true }) target!: number[];
  @IsOptional() @IsInt() @Min(-1) stall?: number;
}
export class ScoreInput {
  @IsObject() score!: Score;
}
export class LightInput {
  @IsInt() @Min(0) contrast!: number;
  @IsInt() @Min(0) focus!: number;
  @IsInt() @Min(0) haze!: number;
}
export type State = Position & {
  phase: string;
  version: number;
  pending: number[];
  score: Score;
  model: Model;
  scoreId: string;
  modelId: string;
  parent?: string;
  preferred: boolean;
  publishedAt?: string;
};
export function opening(
  sc: Score = score,
  m: Model = model,
  parent?: string,
): State {
  return {
    ...openingPosition(sc),
    phase: "Dark",
    version: 0,
    pending: [],
    score: sc,
    model: m,
    scoreId: identity(sc),
    modelId: identity(m),
    preferred: true,
    ...(parent ? { parent } : {}),
  };
}
export function hydrate(s: State): State {
  return {
    ...opening(s.score ?? score, s.model ?? model, s.parent),
    ...s,
    score: s.score ?? score,
    model: s.model ?? model,
    scoreId: s.scoreId ?? identity(s.score ?? score),
    modelId: s.modelId ?? identity(s.model ?? model),
  };
}
export function roleFor(action: string) {
  return action === "record"
    ? "operator"
    : action === "publish"
      ? "critic"
      : "director";
}
export function validateCommand(c: Command) {
  const allowed = [
    "key",
    "version",
    "action",
    "evidence",
    ...(c.action === "queue"
      ? ["target"]
      : c.action === "record"
        ? ["stall"]
        : c.action === "open"
          ? ["score", "parent"]
          : []),
  ];
  if (
    Object.keys(c).some(
      (k) =>
        (c as any)[k] !== undefined &&
        (!allowed.includes(k) || (c as any)[k] === null),
    )
  )
    throw new BadRequestException("Fields do not belong to this action");
  if (c.action === "queue" && !Array.isArray(c.target))
    throw new BadRequestException("queue requires a target");
  if (c.action === "record" && !Number.isInteger(c.stall))
    throw new BadRequestException("record requires an outcome");
  if (c.parent && !c.score)
    throw new BadRequestException("parent requires a revised score");
  if (c.score) {
    const errors = validateScore(c.score);
    if (errors.length) throw new BadRequestException(errors);
  }
}
export function decide(before: State, c: Command, actor: string) {
  validateCommand(c);
  if (roleFor(c.action) !== actor)
    throw new ForbiddenException("This desk cannot perform this action");
  if (c.version !== before.version)
    throw new ConflictException("Version conflict");
  let s = structuredClone(hydrate(before));
  const sc = s.score,
    m = s.model;
  if (s.phase === "Dark" && c.action === "open") {
    if (c.score) s = opening(c.score, m, c.parent);
    const errors = validateScore(s.score);
    if (errors.length) throw new BadRequestException(errors);
    if (!getPlanner(s.score, m).solve(s))
      throw new ConflictException(
        "No guaranteed choreography exists; inspect the certificate or propose a concession",
      );
    s.phase = "Live";
  } else if (s.phase === "Live" && c.action === "queue") {
    if (!c.target) throw new BadRequestException("Target required");
    const geometricError = geometry(s.cells, c.target, sc);
    if (geometricError) throw new BadRequestException(geometricError);
    if (!getPlanner(sc, m).admissible(s, c.target))
      throw new ConflictException(
        "Target is not guaranteed for every permitted outcome",
      );
    s.preferred =
      s.preferred && equal(c.target, getPlanner(sc, m).solve(s)?.target ?? []);
    s.pending = [...c.target];
    s.phase = "Pending";
  } else if (s.phase === "Pending" && c.action === "record") {
    const next = inspect(s, s.pending, c.stall, sc, m);
    if (!next) throw new BadRequestException("Invalid outcome");
    Object.assign(s, next);
    s.pending = [];
    s.phase = "Live";
  } else if (
    s.phase === "Live" &&
    c.action === "submit" &&
    s.tick === sc.haze.length &&
    equal(s.cells, sc.home)
  )
    s.phase = "Review";
  else if (s.phase === "Review" && c.action === "publish")
    s.phase = "Published";
  else throw new ConflictException("Action unavailable for current show phase");
  s.version++;
  return s;
}
export function view(input: State) {
  const s = hydrate(input);
  return { ...s, ...analyse(s, s.score) };
}
