const { Client } = require("pg"),
  { opening, decide } = require("../dist/show"),
  assert = require("node:assert/strict");
const canonical = (v) =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .filter((k) => x[k] !== undefined)
            .map((k) => [k, x[k]]),
        )
      : x,
  );
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    for (const show of (await c.query("SELECT * FROM show ORDER BY id")).rows) {
      const events = (
        await c.query("SELECT * FROM decision WHERE show=$1 ORDER BY version", [
          show.id,
        ])
      ).rows;
      const expected = JSON.parse(show.state);
      let a = opening(expected.score, expected.model, expected.parent);
      for (const e of events) {
        a = decide(a, JSON.parse(e.command), e.actor);
        assert.equal(
          canonical(a),
          canonical(JSON.parse(e.snapshot)),
          show.id + " divergence at " + e.version,
        );
      }
      assert.equal(
        canonical(a),
        canonical(expected),
        show.id + " head divergence",
      );
      console.log(
        JSON.stringify({
          show: show.id,
          verified: true,
          version: a.version,
          phase: a.phase,
        }),
      );
    }
  } finally {
    await c.end();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
