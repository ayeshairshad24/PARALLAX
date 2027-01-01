const fs = require("node:fs"),
  os = require("node:os"),
  { execFile } = require("node:child_process"),
  { login } = require("./rehearsal.cjs");
const base = process.env.BASE_URL || "http://127.0.0.1:8080",
  seed = Number(process.env.WORKLOAD_SEED || 3012026),
  outage = process.env.OUTAGE === "1",
  run =
    process.env.RUN_ID ||
    (outage ? "fault" : "healthy") + "-" + Date.now().toString(36);
const root = "load-" + run.replace(/[^a-z0-9-]/g, "").slice(0, 17),
  prefix = root + "-",
  raw = [],
  commands = [],
  warm = [],
  recovery = [],
  timeline = [];
let completed = 0,
  outageJob = null,
  outageGate = Promise.resolve(),
  stopped = false;
async function request(path, token, body) {
  const start = performance.now(),
    at = new Date().toISOString();
  let status = 0,
    node = null,
    rid = null,
    result = null,
    error = null;
  try {
    const r = await fetch(base + "/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    status = r.status;
    node = r.headers.get("x-node");
    rid = r.headers.get("x-request-id");
    result = await r.json();
  } catch (e) {
    error = e.name + ": " + e.message;
  }
  return {
    at,
    ms: performance.now() - start,
    status,
    node,
    rid,
    result,
    error,
    method: body ? "POST" : "GET",
    show: path.split("/")[2],
    key: body?.key,
    action: body?.action,
  };
}
function compose(...a) {
  return new Promise((resolve, reject) =>
    execFile(
      "docker",
      ["compose", ...a],
      { encoding: "utf8", timeout: 30000 },
      (error, stdout, stderr) => {
        timeline.push({
          at: new Date().toISOString(),
          command: a.join(" "),
          status: error ? error.code : 0,
          output: (stderr || stdout || "").slice(-500),
        });
        if (error)
          reject(Error("Compose outage operation failed: " + error.message));
        else resolve();
      },
    ),
  );
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function interrupt() {
  outageGate = compose("stop", "east");
  await outageGate;
  stopped = true;
  await wait(25000);
  await compose("start", "east");
  stopped = false;
  await wait(9000);
}
const percentile = (a, q) =>
  a.length ? [...a].sort((a, b) => a - b)[Math.ceil(q * a.length) - 1] : null;
async function main() {
  const d = await login("director"),
    o = await login("operator"),
    c = await login("critic"),
    score = (await request("api/score", c)).result;
  const first = score.title === "The Ferryman" ? [1, 7, 13] : [3, 5, 16];
  const command = (id, step, action, version, extra = {}) => ({
    action,
    version,
    key: seed + "-" + id + "-" + step,
    ...extra,
  });
  const warmId = prefix + "warm";
  await request("api/show/" + warmId, d, command(warmId, 0, "open", 0));
  for (let i = 0; i < 100; i++)
    warm.push(await request("api/show/" + warmId, c));
  const start = performance.now();
  await Promise.all(
    Array.from({ length: 20 }, (_, client) =>
      (async () => {
        // Each independent client uses three shows, 3 decisions per show plus one new open; 200 accepted-decision attempts total.
        for (let n = 0; n < 50; n++) {
          await outageGate.catch(() => {});
          const group = Math.floor(n / 5),
            slot = n % 5,
            show = prefix + client + "-" + group;
          let p,
            body,
            token = c;
          if (group < 3 && slot < 3) {
            const action = ["open", "queue", "record"][slot];
            body = command(
              show,
              slot,
              action,
              slot,
              slot === 1 ? { target: first } : slot === 2 ? { stall: -1 } : {},
            );
            token = slot === 2 ? o : d;
          } else if (group === 3 && slot === 0) {
            body = command(show, 0, "open", 0);
            token = d;
          }
          const readShow =
            group < 4 ? show : prefix + client + "-" + ((seed + n) % 3);
          p = await request(
            "api/show/" + (body ? show : readShow),
            token,
            body,
          );
          raw.push({ ...p, client, operation: n });
          if (body)
            commands.push({ show, body, response: p.status, node: p.node });
          completed++;
          if (outage && completed >= 250 && !outageJob)
            outageJob = interrupt().catch((e) => {
              timeline.push({ error: e.message });
              process.exitCode = 1;
            });
        }
      })(),
    ),
  );
  const elapsed = (performance.now() - start) / 1000;
  if (outageJob) await outageJob;
  if (stopped) {
    await compose("start", "east");
    stopped = false;
  }
  if (outage)
    for (let i = 0; i < 100; i++)
      recovery.push(await request("api/show/" + warmId, c));
  const journals = new Map();
  for (const show of new Set(commands.map((x) => x.show))) {
    const row = await request("api/show/" + show + "/events", c);
    journals.set(show, Array.isArray(row.result) ? row.result : []);
  }
  const reconcile = commands.map((x) => ({
    ...x,
    accepted: journals.get(x.show).some((e) => e.key === x.body.key),
    journalVersion:
      journals.get(x.show).find((e) => e.key === x.body.key)?.version ?? null,
  }));
  const unexpected = raw.filter(
      (r) => r.status !== 409 && (r.status < 200 || r.status >= 300),
    ),
    successful = raw.filter((r) => r.status >= 200 && r.status < 300),
    reads = successful.filter((r) => r.method === "GET"),
    nodes = {};
  for (const r of raw)
    nodes[r.node || "unanswered"] = (nodes[r.node || "unanswered"] || 0) + 1;
  const result = {
    seed,
    run,
    outage,
    hardware: {
      platform: os.platform(),
      cpu: os.cpus()[0]?.model,
      logicalCPUs: os.cpus().length,
      memoryBytes: os.totalmem(),
    },
    mix: {
      warmup: warm.length,
      total: raw.length,
      reads: raw.filter((r) => r.method === "GET").length,
      decisions: commands.length,
      independentShows: journals.size,
      journalEntries: [...journals.values()].reduce((a, b) => a + b.length, 0),
    },
    elapsedSeconds: elapsed,
    throughput: raw.length / elapsed,
    p50ms: percentile(
      successful.map((r) => r.ms),
      0.5,
    ),
    p95ms: percentile(
      successful.map((r) => r.ms),
      0.95,
    ),
    liveReadP95ms: percentile(
      reads.map((r) => r.ms),
      0.95,
    ),
    unexpected: unexpected.length,
    conflicts: raw.filter((r) => r.status === 409).length,
    timeouts: raw.filter((r) => r.status === 0).length,
    nodes,
    timeline,
    recoveryNodes: [...new Set(recovery.map((r) => r.node))],
    accepted: reconcile.filter((r) => r.accepted).length,
    acknowledged: reconcile.filter((r) => r.response >= 200 && r.response < 300)
      .length,
    unacknowledged: reconcile.filter(
      (r) => !(r.response >= 200 && r.response < 300),
    ),
    reconcile,
    raw: raw.map(({ result, ...r }) => r),
    warm: warm.map(({ result, ...r }) => r),
    recovery: recovery.map(({ result, ...r }) => r),
  };
  fs.mkdirSync("evidence", { recursive: true });
  fs.writeFileSync(
    "evidence/load-" + run + ".json",
    JSON.stringify(result, null, 2),
  );
  console.log(
    JSON.stringify(
      {
        ...result,
        raw: undefined,
        warm: undefined,
        recovery: undefined,
        reconcile: undefined,
        unacknowledged: result.unacknowledged.length,
      },
      null,
      2,
    ),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
