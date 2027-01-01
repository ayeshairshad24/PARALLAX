const assert = require("node:assert/strict"),
  { login, request } = require("./rehearsal.cjs"),
  fs = require("node:fs");
(async () => {
  const d = await login("director"),
    c = await login("critic"),
    id = "cache-check-" + Date.now().toString(36),
    path = "api/show/" + id;
  const open = await request(path, d, {
    key: "open",
    action: "open",
    version: 0,
  });
  const cold = await request(path, c),
    warm = await request(path, c);
  assert.equal(cold.version, 1);
  assert.deepEqual(cold, warm);
  const plan = await request(path + "/plan", d);
  const queue = await request(path, d, {
    key: "queue",
    action: "queue",
    version: 1,
    target: plan.plan.target,
  });
  const after = await request(path, c);
  assert.equal(after.version, queue.version);
  assert.equal((await request(path + "?at=1", c)).version, 1);
  console.log(
    JSON.stringify({
      show: id,
      cold: cold.version,
      warm: warm.version,
      after: after.version,
      historical: 1,
      note: "Verify hit/miss/fallback counter in Prometheus; acknowledged version must remain visible.",
    }),
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
