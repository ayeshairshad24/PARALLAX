const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  s = require("../dist/stage"),
  { opening, decide, view, validateCommand } = require("../dist/show"),
  o = require("../scripts/oracle.cjs");
const sc = s.score,
  m = s.model,
  a = s.openingPosition(),
  cmd = (action, version, extra = {}) => ({
    key: "test-" + version,
    action,
    version,
    ...extra,
  });
const toy = {
  title: "Small seeded studio",
  home: [0, 2],
  blocked: [],
  seal: [9],
  haze: [0, 2, 4, 6],
  cues: [],
};
test("cell 0 coordinates", () => assert.deepEqual(s.coord(0), [0, 0, 0]));
test("cell 17 coordinates", () => assert.deepEqual(s.coord(17), [2, 2, 1]));
test("projection merges shared ray", () =>
  assert.deepEqual(s.project([0, 3])[0], [0]));
test("three distinct screen equations", () =>
  assert.deepEqual(s.project([16]), [[4], [5], [7], [8]]));
test("labelled ray attribution", () =>
  assert.deepEqual(s.rays([0, 3])[0][0], ["A", "B"]));
test("valid supplied score", () => assert.deepEqual(s.validateScore(sc), []));
test("duplicate home rejected", () =>
  assert(s.validateScore({ ...sc, home: [0, 0, 16] }).length));
test("blocked opening rejected", () =>
  assert(s.validateScore({ ...sc, blocked: [0] }).length));
test("duplicate cue pixels rejected", () =>
  assert(
    s.validateScore({ ...sc, cues: [{ tick: 1, masks: [[1, 1], [], []] }] })
      .length,
  ));
test("cue outside horizon rejected", () =>
  assert(
    s.validateScore({ ...sc, cues: [{ tick: 9, masks: [[], [], []] }] }).length,
  ));
test("unattainable well-formed mask accepted for analysis", () =>
  assert.deepEqual(
    s.validateScore({
      ...sc,
      cues: [{ tick: 1, masks: [[1, 2, 3, 4, 5], [], []] }],
    }),
    [],
  ));
test("invalid haze rejected", () =>
  assert(s.validateScore({ ...sc, haze: [26, 1, 2, 3] }).length));
test("caretaker full union reveals seal", () =>
  assert(
    s.caretaker().seal.every((p) => s.caretaker().full.visible.includes(p)),
  ));
test("caretaker stall hides seal", () =>
  assert(
    !s.caretaker().seal.every((p) => s.caretaker().stall.visible.includes(p)),
  ));
test("distinguish new persistent and shared marks", () => {
  const w = s.wall([0, 2, 16], [3, 2, 16]);
  assert.deepEqual(w.fresh, [1]);
  assert.deepEqual(w.persist, [0]);
  assert.deepEqual(w.both, [2, 8]);
});
test("row wrap movement rejected", () =>
  assert(s.geometry([2, 6], [3, 6], toy)));
test("valid adjacent movement", () =>
  assert.equal(s.geometry([0, 2], [1, 2], toy), null));
test("two cubes swap rejected", () => assert(s.geometry([0, 1], [1, 0], toy)));
test("vacated cell legal at full execution", () =>
  assert.equal(s.geometry([0, 1], [1, 2], toy), null));
test("vacated cell collision on stall rejected", () => {
  const v = { ...s.openingPosition(toy), cells: [0, 1] };
  assert(!s.preview(v, [1, 2], 1, toy, m).ok);
});
test("stationary request can advance beat", () => {
  const p = s.preview(a, a.cells, -1, sc, m);
  assert(p.ok);
  assert.equal(p.next.tick, 1);
  assert.equal(p.next.energy, 0);
});
test("stationary cube cannot stall", () =>
  assert(!s.preview(a, a.cells, 0, sc, m).ok));
test("stall consumes allowance and energy requested", () => {
  const p = s.preview(a, [3, 5, 16], 0, sc, m);
  assert(p.ok);
  assert.equal(p.next.energy, 2);
  assert.equal(p.next.fault, true);
  assert.equal(p.features.focus, 80);
});
test("fault status persists after later full execution", () => {
  const p = s.inspect(a, [3, 5, 16], 0, sc, m);
  assert(s.inspect(p, [3, 5, 16], -1, sc, m).fault);
});
test("second stall rejected", () => {
  const p = s.inspect(a, [3, 5, 16], 0, sc, m);
  assert(!s.inspect(p, [3, 5, 16], 0, sc, m));
});
test("cue extra pixels are violations", () => {
  const t = { ...toy, cues: [{ tick: 1, masks: [[0], [0], [0]] }] };
  assert(!s.preview(s.openingPosition(t), t.home, -1, t, m).ok);
});
test("closing labels cannot exchange", () => {
  const t = { ...s.openingPosition(toy), tick: 3, cells: [2, 0], fault: true };
  assert(!s.preview(t, [2, 0], -1, toy, m).ok);
});
test("vertical move costs 2", () => {
  const p = s.preview(s.openingPosition(toy), [9, 2], -1, toy, m);
  assert.equal(p.cost[0], 2);
});
test("fresh marks only drive contrast", () =>
  assert.equal(s.preview(a, a.cells, -1, sc, m).features.contrast, 0));
test("probability agrees with independent equation", () => {
  const f = { contrast: 40, focus: 80, haze: 12 };
  assert(Math.abs(s.probability(f, m) - o.predict(f, m)) < 1e-12);
});
test("static assignments factor 3 factorial", () => {
  for (const p of s.staticPlacements(sc))
    assert.equal(p.labelledAssignments, p.occupiedSets * 6);
});
test("same-name labelled state distinguishes order", () =>
  assert.notEqual(s.stateKey(a), s.stateKey({ ...a, cells: [2, 0, 16] })));
test("exact Twins known target and energy", () => {
  const r = s.recommend(a);
  assert.deepEqual(r.plan.target, [3, 5, 16]);
  assert.equal(r.plan.value[0], 14);
  assert.equal(r.guaranteed, 1);
});
test("independent verifier validates success/worst cost", () => {
  const p = new s.Planner(sc, m);
  assert(o.verify(sc, m, p.certificate(a), { optimal: true }).valid);
});
test("tampered proof rejects missing branch", () => {
  const p = new s.Planner(sc, m),
    c = p.certificate(a);
  c.entries[c.root].outcomes.pop();
  assert.throws(() => o.verify(sc, m, c), /absent outcomes/);
});
test("impossible early cue yields independent losing proof", () => {
  const t = structuredClone(sc);
  t.cues[0].tick = 1;
  const p = new s.Planner(t, m),
    x = s.openingPosition(t);
  assert.equal(p.solve(x), null);
  assert.equal(o.verify(t, m, p.certificate(x)).value, null);
});
test("minimum early concession has six toggles", () => {
  const t = structuredClone(sc);
  t.cues[0].tick = 1;
  const r = s.propose(t, m);
  assert(r.possible);
  assert.equal(r.edits.length, 6);
  assert.equal(t.cues[0].tick, 1);
});
test("seeded small synthetic optimum agrees", () => {
  let seed = 2357;
  const rnd = () => {
    seed = (seed * 48271) % 2147483647;
    return seed;
  };
  for (let i = 0; i < 3; i++) {
    const home = [rnd() % 8, 8 + (rnd() % 8)];
    const t = { ...toy, home, seal: [9] };
    const scx = s.project(home).slice(0, 3);
    t.cues = [{ tick: 2, masks: scx }];
    assert.deepEqual(
      new s.Planner(t, m).solve(s.openingPosition(t))?.value ?? null,
      o.optimum(t, m).root?.value ?? null,
    );
  }
});
test("opening version zero and Dark", () => {
  assert.equal(opening().version, 0);
  assert.equal(opening().phase, "Dark");
});
test("wrong desk forbidden", () =>
  assert.throws(() => decide(opening(), cmd("open", 0), "critic")));
test("extra action payload denied", () =>
  assert.throws(() => validateCommand(cmd("open", 0, { target: [0, 2, 16] }))));
test("open increments once and leaves input immutable", () => {
  const before = opening(),
    next = decide(before, cmd("open", 0), "director");
  assert.equal(next.version, 1);
  assert.equal(before.version, 0);
});
test("queue reserves without moving or charging", () => {
  let v = decide(opening(), cmd("open", 0), "director");
  v = decide(v, cmd("queue", 1, { target: [3, 5, 16] }), "director");
  assert.equal(v.phase, "Pending");
  assert.equal(v.tick, 0);
  assert.equal(v.energy, 0);
});
test("record returns Live at next version", () => {
  let v = decide(opening(), cmd("open", 0), "director");
  v = decide(v, cmd("queue", 1, { target: [3, 5, 16] }), "director");
  v = decide(v, cmd("record", 2, { stall: -1 }), "operator");
  assert.equal(v.version, 3);
  assert.equal(v.tick, 1);
  assert.equal(v.energy, 2);
});
test("cannot publish without review", () =>
  assert.throws(() => decide(opening(), cmd("publish", 0), "critic")));
test("all four projections in state view", () =>
  assert.equal(view(opening()).masks.length, 4));
