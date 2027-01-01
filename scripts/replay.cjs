const fs = require("node:fs"),
  assert = require("node:assert/strict");
const { opening, view, decide } = require("../dist/show");
const file = JSON.parse(fs.readFileSync(process.argv[2]));
const events = Array.isArray(file) ? file : file.events;
const at = Number(process.argv[3] ?? events.length);
if (!Number.isInteger(at) || at < 0 || at > events.length)
  throw Error("Unknown decision");
const first = events[0]?.snapshot;
let state = opening(first?.score, first?.model, first?.parent);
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
for (const e of events.slice(0, at)) {
  if (e.version !== state.version + 1)
    throw Error("Unexpected version " + e.version);
  state = decide(state, e.command, e.actor);
  if (canonical(state) !== canonical(e.snapshot))
    throw Error("Earliest divergence: version " + e.version);
}
if (
  file.published &&
  at === events.length &&
  canonical(state) !== canonical(file.published)
)
  throw Error("Published snapshot diverges");
console.log(
  JSON.stringify({ verified: true, version: at, state: view(state) }, null, 2),
);
