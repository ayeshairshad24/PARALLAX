const { login, request } = require("./rehearsal.cjs"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
(async () => {
  const mode = process.argv[2] || "prepare",
    name = process.argv[3] || "pending-proof",
    path = "api/show/" + name,
    file = "evidence/" + name + "-pending.json";
  const [d, o, c] = await Promise.all(
    ["director", "operator", "critic"].map(login),
  );
  if (mode === "prepare") {
    let a = await request(path, d, {
      action: "open",
      version: 0,
      key: "opening",
    });
    const plan = await request(path + "/plan", d);
    const queue = {
      action: "queue",
      version: a.version,
      key: "pending-retry",
      target: plan.plan.target,
    };
    a = await request(path, d, queue);
    assert.equal(a.phase, "Pending");
    fs.mkdirSync("evidence", { recursive: true });
    fs.writeFileSync(
      file,
      JSON.stringify({ queue, pending: a, show: name }, null, 2),
    );
    console.log(
      "Pending proof saved: version " +
        a.version +
        "; restart an API replica before resume.",
    );
  } else {
    const saved = JSON.parse(fs.readFileSync(file));
    const current = await request(path, c),
      historic = await request(path + "?at=2", c),
      retry = await request(path, d, saved.queue);
    assert.deepEqual(current, saved.pending);
    assert.deepEqual(historic, saved.pending);
    assert.deepEqual(retry, saved.pending);
    const a = await request(path, o, {
      action: "record",
      version: current.version,
      key: "record-after-restart",
      stall: -1,
    });
    assert.equal(a.version, 3);
    const e = await request(path + "/events", c);
    fs.writeFileSync(
      "evidence/" + name + "-recovery.json",
      JSON.stringify(
        {
          verified: true,
          pendingVersion: historic.version,
          receiptVersion: a.version,
          queueReplayed: retry.version,
          previous: historic.wall.previous,
          current: historic.wall.current,
          unusedStall: !historic.fault,
          journal: e,
        },
        null,
        2,
      ),
    );
    console.log("Recovery verified; operator recorded version " + a.version);
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
