const fs = require("node:fs"),
  crypto = require("node:crypto"),
  rows = require("../data/studio.json");
const { probability } = require("../dist/stage");
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const features = ["contrast/100", "focus/100", "haze/25"];
const groups = {
  fit: rows.filter((r) => r.batch <= 75),
  select: rows.filter((r) => r.batch >= 76 && r.batch <= 90),
  test: rows.filter((r) => r.batch >= 91 && r.batch <= 140),
};
function fit(kind, rows) {
  const fraction = mean(rows.map((r) => r.visible));
  if (kind === "constant")
    return { kind, constant: fraction, version: "fraction-v2" };
  if (kind === "table") {
    const bins = {},
      counts = {};
    for (const r of rows) {
      const k = [
        Math.min(4, Math.floor(r.contrast / 20)),
        Math.min(4, Math.floor(r.focus / 25)),
        Math.min(4, Math.floor(r.haze / 6)),
      ].join(":");
      counts[k] ??= [0, 0];
      counts[k][0] += r.visible;
      counts[k][1]++;
    }
    for (const [k, [sum, n]] of Object.entries(counts))
      bins[k] = (sum + 5 * fraction) / (n + 5);
    return { kind, bins, fallback: fraction, version: "smoothed-table-v2" };
  }
  const w = [0, 0, 0, 0],
    x = (r) => [1, r.contrast / 100, r.focus / 100, r.haze / 25];
  // Deterministic full-batch gradient descent, fixed rate and iterations, no validation leakage.
  for (let epoch = 0; epoch < 1500; epoch++) {
    const grad = [0, 0, 0, 0];
    for (const r of rows) {
      const v = x(r),
        p = 1 / (1 + Math.exp(-v.reduce((s, a, i) => s + a * w[i], 0)));
      for (let i = 0; i < 4; i++) grad[i] += (r.visible - p) * v[i];
    }
    for (let i = 0; i < 4; i++) w[i] += (0.7 * grad[i]) / rows.length;
  }
  return { kind: "logistic", w, version: "logit-v2" };
}
function summary(m, rows) {
  const bands = Array.from({ length: 5 }, () => []);
  const values = rows.map((r) => {
    const p = probability(r, m);
    bands[Math.min(4, Math.floor(p * 5))].push({ p, y: r.visible });
    return (p - r.visible) ** 2;
  });
  return {
    n: rows.length,
    brier: mean(values),
    bands: bands.map((b, i) => ({
      lower: i / 5,
      upper: (i + 1) / 5,
      n: b.length,
      predicted: mean(b.map((x) => x.p)),
      observed: mean(b.map((x) => x.y)),
      empty: !b.length,
    })),
  };
}
const kinds = ["constant", "logistic", "table"],
  models = kinds.map((k) => fit(k, groups.fit));
const selection = models
  .map((m) => ({ kind: m.kind, ...summary(m, groups.select) }))
  .sort((a, b) => a.brier - b.brier);
const finalModels = kinds.map((k) => fit(k, [...groups.fit, ...groups.select]));
const chosen = finalModels.find((m) => m.kind === selection[0].kind);
const final = finalModels.map((m) => ({
  kind: m.kind,
  ...summary(m, groups.test),
}));
const sessions = Array.from({ length: 50 }, (_, i) => {
  const batch = i + 91;
  return {
    batch,
    ...summary(
      chosen,
      groups.test.filter((r) => r.batch === batch),
    ),
  };
}).sort((a, b) => b.brier - a.brier);
const calibration = final.find((x) => x.kind === chosen.kind);
const report = {
  datasetSha256: crypto
    .createHash("sha256")
    .update(fs.readFileSync("data/studio.json"))
    .digest("hex"),
  split: {
    fit: [1, 75, groups.fit.length],
    selection: [76, 90, groups.select.length],
    evaluation: [91, 140, groups.test.length],
  },
  features,
  methods: {
    constant: "training positive fraction",
    logistic: "batch gradient descent; rate 0.7, 1500 iterations",
    table:
      "discretized three-dimensional lookup with five prior pseudo-observations",
  },
  selection,
  final,
  poorSession: sessions[0],
  chosen: chosen.kind,
  models: finalModels,
  examples: groups.test.slice(0, 5).map((r) => ({
    input: { contrast: r.contrast, focus: r.focus, haze: r.haze },
    p: probability(r, chosen),
  })),
};
const output = {
  ...chosen,
  features,
  calibration,
  trainingRows: 1800,
  datasetSha256: report.datasetSha256,
};
fs.mkdirSync("evidence", { recursive: true });
fs.writeFileSync("data/model.json", JSON.stringify(output, null, 2) + "\n");
fs.writeFileSync(
  "evidence/lighting.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(
  JSON.stringify(
    {
      chosen: chosen.kind,
      selection: selection.map((x) => [x.kind, x.brier]),
      test: final.map((x) => [x.kind, x.brier]),
      poorSession: sessions[0].batch,
    },
    null,
    2,
  ),
);
