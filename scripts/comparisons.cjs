const fs = require("node:fs"),
  s = require("../dist/stage");
const report = {};
for (const [name, sc] of [
  ["twins", require("../data/orbit.json")],
  ["ferryman", require("../data/tide.json")],
]) {
  const p = new s.Planner(sc, s.model),
    root = s.openingPosition(sc),
    cert = p.certificate(root);
  let example = null;
  for (const e of Object.values(cert.entries)) {
    if (e.success || e.losing) continue;
    const state = { ...e.state, previous: e.state.cells, energy: 0, loss: 0 },
      g = s.greedy(state, sc, s.model);
    if (g.target && !s.equal(g.target, e.target)) {
      const allowed = p.admissible(state, g.target);
      example = {
        state: e.state,
        greedy: g,
        greedyGuaranteed: allowed,
        greedyValue: allowed
          ? s
              .outcomes(state, g.target)
              .map((o) => {
                const t = s.preview(state, g.target, o, sc, s.model);
                return s.add(t.cost, p.solve(t.next).value);
              })
              .sort(s.compare)
              .at(-1)
          : null,
        preferred: e.target,
        preferredValue: e.value,
        greedyOutcomes: s.outcomes(state, g.target).map((o) => ({
          outcome: o,
          reason: s.preview(state, g.target, o, sc, s.model).reason ?? null,
          continuation: s.preview(state, g.target, o, sc, s.model).ok
            ? !!p.solve(s.preview(state, g.target, o, sc, s.model).next)
            : false,
        })),
      };
      if (!allowed) break;
    }
  }
  report[name] = {
    example,
    explanation:
      "Greedy minimizes total Manhattan distance to any assignment at next cue, considering legal full execution only. Exact policy considers all permitted outcomes and future cost.",
  };
}
fs.writeFileSync(
  "evidence/greedy-comparison.json",
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report, null, 2));
