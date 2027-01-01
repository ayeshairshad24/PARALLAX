import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const data = (name: string) =>
  JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
export type Cue = { tick: number; masks: number[][] };
export type Score = {
  title: string;
  home: number[];
  blocked: number[];
  seal: number[];
  haze: number[];
  cues: Cue[];
};
export type Model = {
  version: string;
  w?: number[];
  kind?: string;
  constant?: number;
  bins?: Record<string, number>;
  fallback?: number;
  [key: string]: any;
};
export const score: Score = data(
  process.env.SCORE === "tide" ? "tide" : "orbit",
);
export const model: Model = data("model");
export type Position = {
  cells: number[];
  previous?: number[];
  tick: number;
  energy: number;
  loss: number;
  fault: boolean;
};
export type Pair = [number, number];
export const unique = (a: number[]) => [...new Set(a)].sort((a, b) => a - b);
export const equal = (a: number[], b: number[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
export const compare = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++)
    if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};
export const add = (a: Pair, b: Pair): Pair => [a[0] + b[0], a[1] + b[1]];
export const identity = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
export const coord = (i: number) => [
  i % 3,
  Math.floor(i / 3) % 3,
  Math.floor(i / 9),
];
const coordinates = Array.from({ length: 18 }, (_, i) => coord(i));
const marks = coordinates.map(([x, y, z]) => [
  x + 3 * z,
  y + 3 * z,
  x + 3 * y,
  x + y + 5 * z,
]);
export const manhattan = (a: number, b: number) =>
  coordinates[a].reduce((s, x, i) => s + Math.abs(x - coordinates[b][i]), 0);
const neighbours = coordinates.map((_, a) =>
  coordinates.map((_, b) => b).filter((b) => manhattan(a, b) === 1),
);
export function project(a: number[]) {
  return [0, 1, 2, 3].map((k) => unique(a.map((p) => marks[p][k])));
}
export function rays(a: number[]) {
  return [0, 1, 2, 3].map((k) =>
    Object.fromEntries(
      project(a)[k].map((p) => [
        p,
        a.flatMap((c, i) =>
          marks[c][k] === p ? [String.fromCharCode(65 + i)] : [],
        ),
      ]),
    ),
  );
}
export function wall(prior: number[], cells: number[], opening = false) {
  const previous = opening ? [] : project(prior)[3],
    current = project(cells)[3];
  return {
    previous,
    current,
    visible: unique([...previous, ...current]),
    fresh: current.filter((p) => !previous.includes(p)),
    persist: previous.filter((p) => !current.includes(p)),
    both: current.filter((p) => previous.includes(p)),
    previousRays: opening ? {} : rays(prior)[3],
    currentRays: rays(cells)[3],
  };
}
const inRange = (x: unknown, n: number) =>
  Number.isInteger(x) && Number(x) >= 0 && Number(x) < n;
const validArray = (x: any, n: number) =>
  Array.isArray(x) &&
  x.every((v) => inRange(v, n)) &&
  new Set(x).size === x.length;
export function validateScore(s: any): string[] {
  const errors: string[] = [];
  if (!s || typeof s !== "object" || Array.isArray(s))
    return ["Score must be an object"];
  if (
    Object.keys(s).some(
      (k) => !["title", "home", "blocked", "seal", "haze", "cues"].includes(k),
    )
  )
    errors.push("Unknown score field");
  if (typeof s.title !== "string" || !s.title.trim())
    errors.push("title must be nonempty");
  if (!validArray(s.home, 18) || s.home.length < 2 || s.home.length > 4)
    errors.push("home requires 2–4 unique lattice cells");
  if (!validArray(s.blocked, 18) || s.blocked.length > 4)
    errors.push("blocked requires 0–4 unique lattice cells");
  if (
    Array.isArray(s.home) &&
    Array.isArray(s.blocked) &&
    s.home.some((p: number) => s.blocked.includes(p))
  )
    errors.push("Opening occupies blocked cell");
  if (!validArray(s.seal, 10) || s.seal.length < 1)
    errors.push("seal requires unique pixels 0–9");
  if (
    !Array.isArray(s.haze) ||
    s.haze.length < 4 ||
    s.haze.length > 8 ||
    !s.haze.every((v: any) => inRange(v, 26))
  )
    errors.push("haze requires 4–8 integers 0–25");
  if (!Array.isArray(s.cues)) errors.push("cues must be an array");
  else {
    let last = 0;
    for (const c of s.cues) {
      if (
        !c ||
        Object.keys(c).some((k) => !["tick", "masks"].includes(k)) ||
        !Number.isInteger(c.tick) ||
        c.tick <= last ||
        c.tick > (s.haze?.length ?? 0)
      ) {
        errors.push("Cue beats must be unique, increasing and within horizon");
      }
      last = c?.tick ?? last;
      if (
        !Array.isArray(c?.masks) ||
        c.masks.length !== 3 ||
        !c.masks.every((m: any, i: number) => validArray(m, [6, 6, 9][i]))
      )
        errors.push("Cue requires three masks with unique in-range pixels");
    }
  }
  if (
    errors.length === 0 &&
    s.seal.every((p: number) => project(s.home)[3].includes(p))
  )
    errors.push("Opening reveals the seal");
  return errors;
}
export function probability(
  s: { contrast: number; focus: number; haze: number },
  m: Model = model,
) {
  if (m.kind === "constant") return Number(m.constant);
  if (m.kind === "table") {
    const key = [
      Math.min(4, Math.floor(s.contrast / 20)),
      Math.min(4, Math.floor(s.focus / 25)),
      Math.min(4, Math.floor(s.haze / 6)),
    ].join(":");
    return m.bins?.[key] ?? Number(m.fallback);
  }
  const x = [1, s.contrast / 100, s.focus / 100, s.haze / 25];
  return 1 / (1 + Math.exp(-x.reduce((a, v, i) => a + v * (m.w ?? [])[i], 0)));
}
export function cueDiff(cells: number[], tick: number, sc: Score = score) {
  const masks = project(cells),
    cue = sc.cues.find((c) => c.tick === tick);
  return cue
    ? cue.masks.map((m, i) => ({
        missing: m.filter((p) => !masks[i].includes(p)),
        extra: masks[i].filter((p) => !m.includes(p)),
      }))
    : [];
}
export function analyse(s: Position, sc: Score = score) {
  const masks = project(s.cells),
    diff = cueDiff(s.cells, s.tick, sc),
    salt = wall(s.previous ?? s.cells, s.cells, s.tick === 0);
  return {
    masks,
    distance: diff.map((d) => d.missing.length + d.extra.length),
    diff,
    match: diff.every((d) => !d.missing.length && !d.extra.length),
    next: sc.cues.find((c) => c.tick > s.tick),
    wall: salt,
    breach: sc.seal.every((p) => salt.visible.includes(p)),
    rays: rays(s.cells),
    removal: s.cells.map((_, i) => project(s.cells.filter((_, j) => i !== j))),
  };
}
export function geometry(
  from: number[],
  target: number[],
  sc: Score = score,
): string | null {
  if (
    !Array.isArray(target) ||
    target.length !== from.length ||
    !target.every((i) => inRange(i, 18) && !sc.blocked.includes(i))
  )
    return "Target contains an invalid or blocked cell";
  if (unique(target).length !== target.length) return "Duplicate destination";
  const moving = target.flatMap((v, i) => (v !== from[i] ? [i] : []));
  if (moving.length > 2) return "More than two cube instructions";
  if (moving.some((i) => manhattan(from[i], target[i]) !== 1))
    return "A move must change exactly one coordinate by one unit";
  for (let i = 0; i < from.length; i++)
    for (let j = i + 1; j < from.length; j++) {
      if (from[i] === target[j] && from[j] === target[i])
        return "Cubes exchange positions";
      // Relative positions are affine; solve d + t*v = 0 exactly with integer cross products.
      const d = coordinates[from[i]].map((a, k) => a - coordinates[from[j]][k]);
      const v = coordinates[target[i]].map(
        (a, k) =>
          a -
          coordinates[from[i]][k] -
          coordinates[target[j]][k] +
          coordinates[from[j]][k],
      );
      const k = v.findIndex((x) => x !== 0);
      if (k >= 0) {
        const num = -d[k],
          den = v[k];
        if (
          num / den >= 0 &&
          num / den <= 1 &&
          d.every((x, l) => x * den + num * v[l] === 0)
        )
          return "Simultaneous trajectories collide";
      }
    }
  return null;
}
export function outcomes(s: Position, target: number[]) {
  return [
    -1,
    ...(s.fault ? [] : target.flatMap((v, i) => (v !== s.cells[i] ? [i] : []))),
  ];
}
export function preview(
  s: Position,
  target: number[],
  stall = -1,
  sc: Score = score,
  m: Model = model,
) {
  const moving = Array.isArray(target)
    ? target.flatMap((v, i) => (v !== s.cells[i] ? [i] : []))
    : [];
  let reason = geometry(s.cells, target, sc);
  if (s.tick >= sc.haze.length) reason ??= "Curtain already reached";
  if (
    !Number.isInteger(stall) ||
    !outcomes(s, Array.isArray(target) ? target : []).includes(stall)
  )
    reason ??= "Stall is not permitted";
  if (
    !Array.isArray(target) ||
    target.length !== s.cells.length ||
    !target.every((v) => inRange(v, 18))
  )
    return { ok: false, reason, proposed: target, moving, realised: null };
  const cells = target.map((v, i) => (i === stall ? s.cells[i] : v));
  reason ??= geometry(s.cells, cells, sc);
  const tick = s.tick + 1,
    salt = wall(s.cells, cells),
    diff = cueDiff(cells, tick, sc);
  if (sc.seal.every((p) => salt.visible.includes(p)))
    reason ??= "Visible salt wall contains the forbidden seal";
  if (diff.some((d) => d.missing.length || d.extra.length))
    reason ??= "Actual audience masks differ from cue";
  if (tick === sc.haze.length && !equal(cells, sc.home))
    reason ??= "Closing pose does not return each label home";
  const energy = moving.reduce(
    (n, i) => n + (Math.abs(target[i] - s.cells[i]) === 9 ? 2 : 1),
    0,
  );
  const features = {
    contrast: 20 * salt.fresh.length,
    focus: 100 - 20 * cells.filter((v, i) => v !== s.cells[i]).length,
    haze: sc.haze[s.tick],
  };
  const p = probability(features, m),
    loss = Math.round(1000 * (1 - p));
  const next: Position = {
    tick,
    cells,
    previous: [...s.cells],
    energy: s.energy + energy,
    loss: s.loss + loss,
    fault: s.fault || stall >= 0,
  };
  return {
    ok: !reason,
    reason,
    proposed: target,
    moving,
    realised: cells,
    next,
    wall: salt,
    masks: project(cells),
    rays: rays(cells),
    diff,
    features,
    p,
    cost: [energy, loss] as Pair,
  };
}
export function inspect(
  s: Position,
  target: number[],
  stall = -1,
  sc: Score = score,
  m: Model = model,
): Position | null {
  const p = preview(s, target, stall, sc, m);
  return p.ok ? p.next! : null;
}
const geoCache = new Map<string, number[][]>();
export function options(s: Position, sc: Score = score) {
  if (s.tick >= sc.haze.length) return [];
  const key = sc.blocked.join(",") + "/" + s.cells.join(",");
  const old = geoCache.get(key);
  if (old) return old;
  const out: number[][] = [];
  function visit(a: number[], n: number) {
    const i = a.length;
    if (i === s.cells.length) {
      if (!geometry(s.cells, a, sc)) out.push(a);
      return;
    }
    for (const c of [s.cells[i], ...(n < 2 ? neighbours[s.cells[i]] : [])])
      if (!a.includes(c) && !sc.blocked.includes(c))
        visit([...a, c], n + Number(c !== s.cells[i]));
  }
  visit([], 0);
  out.sort(compare);
  if (geoCache.size > 40000) geoCache.clear();
  geoCache.set(key, out);
  return out;
}
type Placement = { cells: number[]; masks: number[][] };
const placementCache = new Map<string, Placement[]>();
function placements(sc: Score) {
  const key = sc.home.length + "/" + sc.blocked.join(",");
  const old = placementCache.get(key);
  if (old) return old;
  const out: Placement[] = [];
  function visit(a: number[], next: number) {
    if (a.length === sc.home.length) {
      out.push({ cells: a, masks: project(a).slice(0, 3) });
      return;
    }
    for (let i = next; i < 18; i++)
      if (!sc.blocked.includes(i)) visit([...a, i], i + 1);
  }
  visit([], 0);
  placementCache.set(key, out);
  return out;
}
function permutations(a: number[]): number[][] {
  if (a.length === 0) return [[]];
  return a.flatMap((v, i) =>
    permutations(a.filter((_, j) => j !== i)).map((t) => [v, ...t]),
  );
}
function maskEqual(a: number[][], b: number[][]) {
  return a.every((v, i) => equal(v, unique(b[i])));
}
export function staticPlacements(sc: Score = score) {
  return sc.cues.map((c) => {
    const sets = placements(sc)
      .filter((p) => maskEqual(p.masks, c.masks))
      .map((p) => p.cells);
    const assignments = sets.flatMap(permutations);
    return {
      tick: c.tick,
      sets,
      assignments,
      occupiedSets: sets.length,
      labelledAssignments: assignments.length,
    };
  });
}
export const openingPosition = (sc: Score = score): Position => ({
  cells: [...sc.home],
  previous: [...sc.home],
  tick: 0,
  energy: 0,
  loss: 0,
  fault: false,
});
type Node = {
  value: Pair;
  target: number[];
  worst: number;
  guaranteed: number;
} | null;
export const stateKey = (s: Position) =>
  [s.tick, s.fault ? 1 : 0, ...s.cells].join(":");
export class Planner {
  memo = new Map<string, Node>();
  started = performance.now();
  peak = process.memoryUsage().heapUsed;
  private cueAssignments: ReturnType<typeof staticPlacements>;
  private valid: boolean;
  constructor(
    public sc: Score = score,
    public m: Model = model,
    public robust = true,
  ) {
    this.cueAssignments = staticPlacements(sc);
    this.valid = validateScore(sc).length === 0;
  }
  reachable(s: Position) {
    const rem = this.sc.haze.length - s.tick;
    const d = s.cells.map((c, i) => manhattan(c, this.sc.home[i]));
    if (d.some((x) => x > rem) || d.reduce((a, b) => a + b, 0) > 2 * rem)
      return false;
    const cue = this.cueAssignments.find((c) => c.tick > s.tick);
    if (cue) {
      const r = cue.tick - s.tick;
      if (
        !cue.assignments.some((a) => {
          const d = a.map((v, i) => manhattan(v, s.cells[i]));
          return (
            d.every((v) => v <= r) && d.reduce((x, y) => x + y, 0) <= 2 * r
          );
        })
      )
        return false;
    }
    return true;
  }
  solve(s: Position): Node {
    const key = stateKey(s),
      old = this.memo.get(key);
    if (old !== undefined || this.memo.has(key)) return old ?? null;
    if (!this.valid || !this.reachable(s)) {
      this.memo.set(key, null);
      return null;
    }
    if (s.tick === this.sc.haze.length) {
      const end = equal(s.cells, this.sc.home)
        ? { value: [0, 0] as Pair, target: [], worst: -1, guaranteed: 0 }
        : null;
      this.memo.set(key, end);
      return end;
    }
    let best: Node = null;
    // Search low-energy candidates first. A geometric lower bound on the
    // return home is admissible; candidates already worse than the current
    // minimax value need not be evaluated further. Tie order remains explicit.
    const energy = (target: number[]) =>
      target.reduce(
        (n, v, i) =>
          n + (v === s.cells[i] ? 0 : Math.abs(v - s.cells[i]) === 9 ? 2 : 1),
        0,
      );
    const returnBound = (cells: number[]) =>
      cells.reduce(
        (n, v, i) =>
          n +
          coordinates[v].reduce(
            (d, x, k) =>
              d +
              Math.abs(x - coordinates[this.sc.home[i]][k]) * (k === 2 ? 2 : 1),
            0,
          ),
        0,
      );
    const candidates = [...options(s, this.sc)].sort(
      (a, b) =>
        energy(a) + returnBound(a) - energy(b) - returnBound(b) ||
        energy(a) - energy(b) ||
        compare(a, b),
    );
    for (const target of candidates) {
      let worst: Pair = [-1, -1],
        worstOutcome = -1,
        legal = true;
      for (const outcome of this.robust ? outcomes(s, target) : [-1]) {
        const p = preview(s, target, outcome, this.sc, this.m);
        if (
          !p.ok ||
          (best && p.cost![0] + returnBound(p.next!.cells) > best.value[0])
        ) {
          legal = false;
          break;
        }
        const tail = this.solve(p.next!);
        if (!tail) {
          legal = false;
          break;
        }
        const cost = add(p.cost!, tail.value);
        if (compare(cost, worst) > 0) {
          worst = cost;
          worstOutcome = outcome;
        }
        if (
          best &&
          (compare(worst, best.value) > 0 ||
            (compare(worst, best.value) === 0 &&
              compare(target, best.target) > 0))
        ) {
          legal = false;
          break;
        }
      }
      if (
        legal &&
        (!best ||
          compare(worst, best.value) < 0 ||
          (compare(worst, best.value) === 0 &&
            compare(target, best.target) < 0))
      )
        best = { value: worst, target, worst: worstOutcome, guaranteed: 0 };
      // A stationary target is the only zero-energy instruction; no positive
      // energy target can tie a zero-energy continuation.
      if (best?.value[0] === 0) break;
    }
    this.memo.set(key, best);
    if (this.memo.size % 100 === 0)
      this.peak = Math.max(this.peak, process.memoryUsage().heapUsed);
    return best;
  }
  admissible(s: Position, target: number[]) {
    if (geometry(s.cells, target, this.sc) || s.tick >= this.sc.haze.length)
      return false;
    return (this.robust ? outcomes(s, target) : [-1]).every((o) => {
      const p = preview(s, target, o, this.sc, this.m);
      return p.ok && !!this.solve(p.next!);
    });
  }
  trace(s: Position, mode: "worst" | "full" = "full") {
    const path: any[] = [];
    let a = s;
    while (a.tick < this.sc.haze.length) {
      const node = this.solve(a);
      if (!node) break;
      const o = mode === "worst" ? node.worst : -1,
        p = preview(a, node.target, o, this.sc, this.m);
      path.push({
        tick: a.tick + 1,
        target: node.target,
        outcome: o,
        cells: p.realised,
        cost: p.cost,
        wall: p.wall,
      });
      a = p.next!;
    }
    return {
      path,
      energy: a.energy - s.energy,
      loss: a.loss - s.loss,
      completed: a.tick === this.sc.haze.length && equal(a.cells, this.sc.home),
    };
  }
  certificate(s: Position) {
    const entries: Record<string, any> = {};
    const visit = (a: Position) => {
      const key = stateKey(a);
      if (entries[key]) return key;
      const node = this.solve(a);
      if (a.tick === this.sc.haze.length && node) {
        entries[key] = {
          state: { cells: a.cells, tick: a.tick, fault: a.fault },
          value: [0, 0],
          success: true,
        };
        return key;
      }
      if (node) {
        const entry: any = {
          state: { cells: a.cells, tick: a.tick, fault: a.fault },
          target: node.target,
          value: node.value,
          outcomes: [],
        };
        entries[key] = entry;
        for (const o of outcomes(a, node.target)) {
          const pr = preview(a, node.target, o, this.sc, this.m);
          entry.outcomes.push({
            outcome: o,
            cost: pr.cost,
            next: visit(pr.next!),
          });
        }
        return key;
      }
      const entry: any = {
        state: { cells: a.cells, tick: a.tick, fault: a.fault },
        losing: true,
        rejections: [],
      };
      entries[key] = entry;
      if (a.tick === this.sc.haze.length) {
        entry.reason = "Labelled closing pose differs";
        return key;
      }
      // Even a distance-pruned state gets concrete witnesses: enumerate every legal geometry.
      for (const target of options(a, this.sc)) {
        let witness: any;
        for (const o of outcomes(a, target)) {
          const pr = preview(a, target, o, this.sc, this.m);
          if (!pr.ok) {
            witness = { target, outcome: o, reason: pr.reason };
            break;
          }
          if (!this.solve(pr.next!)) {
            witness = { target, outcome: o, next: visit(pr.next!) };
            break;
          }
        }
        if (!witness) throw Error("Unjustified losing state");
        entry.rejections.push(witness);
      }
      return key;
    };
    const root = visit(s);
    return {
      scoreId: identity(this.sc),
      modelId: identity(this.m),
      root,
      entries,
      worst: this.solve(s) ? this.trace(s, "worst") : null,
    };
  }
  result(s: Position, certificate = false) {
    const best = this.solve(s);
    const geometric = options(s, this.sc);
    const guaranteed = best
      ? geometric.filter((t) => this.admissible(s, t)).length
      : 0;
    return {
      scoreId: identity(this.sc),
      modelId: identity(this.m),
      states: this.memo.size,
      elapsedMs: Math.round(performance.now() - this.started),
      peakHeapBytes: this.peak,
      peakRssBytes: process.resourceUsage().maxRSS * 1024,
      geometric: geometric.length,
      guaranteed,
      plan: best
        ? {
            target: best.target,
            value: best.value,
            cost: best.value[0],
            path: this.trace(s).path.map((p) => p.target),
            worst: this.trace(s, "worst"),
            uninterrupted: this.trace(s),
            outcomes: (this.robust ? outcomes(s, best.target) : [-1])
              .filter(() => best.target.length)
              .map((o) => {
                const p = preview(s, best.target, o, this.sc, this.m);
                return {
                  outcome: o,
                  cells: p.realised,
                  cost: p.cost,
                  next: stateKey(p.next!),
                  nextTarget: this.solve(p.next!)?.target,
                  value: this.solve(p.next!)?.value,
                };
              }),
          }
        : null,
      ...(certificate ? { certificate: this.certificate(s) } : {}),
    };
  }
}
const planners = new Map<string, Planner>();
export function getPlanner(sc: Score = score, m: Model = model, robust = true) {
  const key = identity(sc) + identity(m) + robust;
  let p = planners.get(key);
  if (!p) {
    if (planners.size >= 8) planners.delete(planners.keys().next().value!);
    p = new Planner(sc, m, robust);
    planners.set(key, p);
  }
  return p;
}
export function recommend(
  s: Position,
  sc: Score = score,
  m: Model = model,
  certificate = false,
) {
  return getPlanner(sc, m).result(s, certificate);
}
export function greedy(s: Position, sc: Score = score, m: Model = model) {
  const assignments = staticPlacements(sc).find((c) => c.tick > s.tick)
    ?.assignments ?? [sc.home];
  let best: number[] | null = null,
    cost = Infinity;
  for (const t of options(s, sc)) {
    const p = preview(s, t, -1, sc, m);
    if (!p.ok) continue;
    const d = Math.min(
      ...assignments.map((a) =>
        a.reduce((n, v, i) => n + manhattan(v, t[i]), 0),
      ),
    );
    if (d < cost) {
      best = t;
      cost = d;
    }
  }
  return { target: best, distance: Number.isFinite(cost) ? cost : null };
}
export function caretaker() {
  const home = [0, 2, 16],
    target = [3, 2, 16],
    seal = [0, 1, 2];
  return {
    home,
    target,
    seal,
    full: wall(home, target),
    stall: wall(home, home),
    frames: [project(home)[3], project(target)[3]],
    explanation:
      "A moves from mark 0 to mark 1. The persistent mark 0 plus fresh mark 1 and B’s mark 2 reveal the seal. If A stalls, mark 1 never appears. The receipt identifies which exposure actually occurred.",
  };
}
export type Edit = [number, number, number];
function editsFor(c: Cue, masks: number[][]): Edit[] {
  return c.masks.flatMap((m, i) =>
    unique([...m, ...masks[i]])
      .filter((p) => m.includes(p) !== masks[i].includes(p))
      .map((p) => [c.tick, i, p] as Edit),
  );
}
export function propose(sc: Score = score, m: Model = model) {
  const candidates = sc.cues.map((c) => {
    const byMask = new Map<string, { masks: number[][]; edits: Edit[] }>();
    const rem = sc.haze.length - c.tick;
    if (c.tick === sc.haze.length) {
      const masks = project(sc.home).slice(0, 3);
      return [{ masks, edits: editsFor(c, masks) }];
    }
    const first =
      c.tick === 1
        ? new Set(
            options(openingPosition(sc), sc).flatMap((t) => {
              const ps = outcomes(openingPosition(sc), t).map((o) =>
                preview(openingPosition(sc), t, o, { ...sc, cues: [] }, m),
              );
              return ps.every(
                (p) =>
                  p.ok &&
                  maskEqual(p.masks!.slice(0, 3), ps[0].masks!.slice(0, 3)),
              )
                ? [JSON.stringify(ps[0].masks!.slice(0, 3))]
                : [];
            }),
          )
        : null;
    for (const p of placements(sc)) {
      if (
        sc.seal.every(
          (v) => p.masks[3]?.includes(v) ?? project(p.cells)[3].includes(v),
        )
      )
        continue;
      const key = JSON.stringify(p.masks);
      if (byMask.has(key) || (first && !first.has(key))) continue;
      if (
        !permutations(p.cells).some((a) => {
          const d = a.map((v, i) => manhattan(v, sc.home[i]));
          return (
            d.every((x) => x <= Math.min(c.tick, rem)) &&
            d.reduce((x, y) => x + y, 0) <= 2 * Math.min(c.tick, rem)
          );
        })
      )
        continue;
      byMask.set(key, { masks: p.masks, edits: editsFor(c, p.masks) });
    }
    return [...byMask.values()].sort(
      (a, b) =>
        a.edits.length - b.edits.length ||
        compare(a.edits.flat(), b.edits.flat()),
    );
  });
  if (candidates.some((a) => a.length === 0))
    return {
      possible: false,
      reason: "No possible masks for a fixed cue beat",
      tested: 0,
    };
  let tested = 0;
  const started = performance.now();
  const min = candidates.map((a) => a[0].edits.length),
    max = candidates.map((a) => Math.max(...a.map((x) => x.edits.length)));
  const suffix = (a: number[], i: number) =>
    a.slice(i).reduce((x, y) => x + y, 0);
  for (let budget = suffix(min, 0); budget <= suffix(max, 0); budget++) {
    let best: { score: Score; edits: Edit[]; value: Pair } | null = null;
    function visit(
      i: number,
      left: number,
      chosen: typeof sc.cues,
      edits: Edit[],
    ) {
      if (left < suffix(min, i) || left > suffix(max, i)) return;
      if (i === candidates.length) {
        if (left !== 0) return;
        if (best && compare(edits.flat(), best.edits.flat()) >= 0) return;
        const revised = { ...sc, cues: chosen };
        const p = new Planner(revised, m);
        tested++;
        const node = p.solve(openingPosition(revised));
        if (node) best = { score: revised, edits, value: node.value };
        return;
      }
      for (const c of candidates[i]) {
        if (c.edits.length > left) break;
        visit(
          i + 1,
          left - c.edits.length,
          [...chosen, { tick: sc.cues[i].tick, masks: c.masks }],
          [...edits, ...c.edits],
        );
      }
    }
    visit(0, budget, [], []);
    if (best)
      return {
        possible: true,
        ...(best as any),
        tested,
        elapsedMs: Math.round(performance.now() - started),
        parentScore: identity(sc),
      };
  }
  return {
    possible: false,
    tested,
    reason:
      "No audience mask arrangement admits the fixed wall and movement obligations",
  };
}
