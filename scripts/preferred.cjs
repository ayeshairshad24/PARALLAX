const { login, request } = require("./rehearsal.cjs"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
(async () => {
  const [director, operator, critic] = await Promise.all(
    ["director", "operator", "critic"].map(login),
  );
  const id = process.argv[2] || "preferred-" + Date.now().toString(36),
    stallBeat = Number(process.argv[3] || 5),
    path = "api/show/" + id;
  let state = await request(path, director);
  const perform = async (a, token, extra = {}) =>
    (state = await request(path, token, {
      key: crypto.randomUUID(),
      version: state.version,
      action: a,
      ...extra,
    }));
  await perform("open", director);
  const root = await request(path + "/plan?certificate=1", director);
  while (state.tick < state.score.haze.length) {
    const plan = (await request(path + "/plan", director)).plan;
    assert(plan);
    await perform("queue", director, { target: plan.target });
    const moving = state.pending.findIndex((c, i) => c !== state.cells[i]);
    const stall =
      state.tick + 1 === stallBeat && !state.fault && moving >= 0 ? moving : -1;
    await perform("record", operator, { stall });
  }
  await perform("submit", director);
  await perform("publish", critic);
  const events = await request(path + "/events", critic);
  assert.equal(state.phase, "Published");
  assert.equal(state.preferred, true);
  fs.mkdirSync("evidence", { recursive: true });
  fs.writeFileSync(
    "evidence/" + id + ".json",
    JSON.stringify(
      {
        score: state.score,
        model: state.model,
        certificate: root.certificate,
        events,
        published: events.at(-1).snapshot,
      },
      null,
      2,
    ),
  );
  console.log(id, state.phase, state.version, state.energy, state.loss);
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
