const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { login, request } = require("./rehearsal.cjs");
(async () => {
  const d = await login("director"),
    c = await login("critic"),
    id = "worker-" + Date.now().toString(36),
    path = "api/show/" + id,
    score = {
      title: "Four-cube boundary",
      home: [0, 2, 6, 8],
      blocked: [],
      seal: [9],
      haze: [1, 2, 3, 4, 5, 6, 7, 8],
      cues: [],
    };
  await request(path + "/draft", d, { score });
  const start = performance.now();
  let complete = false;
  const pending = request(path + "/plan", d).then((p) => {
    complete = true;
    return p;
  });
  const samples = [];
  for (let i = 0; i < 20; i++) {
    const began = performance.now();
    const read = await request(path, c);
    assert.equal(read.version, 0);
    samples.push({
      ms: performance.now() - began,
      calculationComplete: complete,
    });
    await new Promise((r) => setTimeout(r, 100));
  }
  const result = await pending;
  const sorted = samples.map((r) => r.ms).sort((a, b) => a - b);
  assert(result.plan);
  const report = {
    score,
    scoreId: result.scoreId,
    modelId: result.modelId,
    states: result.states,
    geometric: result.geometric,
    guaranteed: result.guaranteed,
    value: result.plan.value,
    plannerElapsedMs: result.elapsedMs,
    wallElapsedMs: performance.now() - start,
    peakRssBytes: result.peakRssBytes,
    peakHeapBytes: result.peakHeapBytes,
    concurrentReads: samples,
    readsWhileCalculating: samples.filter((x) => !x.calculationComplete).length,
    readP95ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
  fs.mkdirSync("evidence", { recursive: true });
  fs.writeFileSync(
    "evidence/worker-responsiveness.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
