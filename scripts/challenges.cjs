const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  s = require("../dist/stage"),
  o = require("./oracle.cjs"),
  { opening, decide } = require("../dist/show");
fs.mkdirSync("evidence", { recursive: true });
const save = (n, v) =>
  fs.writeFileSync(
    "evidence/" + n + ".json",
    JSON.stringify(v, null, 2) + "\n",
  );
const sc1 = require("../data/orbit.json"),
  sc2 = require("../data/tide.json"),
  m = s.model,
  lighting = require("../evidence/lighting.json");
function fixed(sc, commands) {
  const targets = commands
      .filter((c) => c.action === "queue")
      .map((c) => c.target),
    actual = commands.filter((c) => c.action === "record").map((c) => c.stall);
  const trace = (os) => {
    let a = s.openingPosition(sc),
      rows = [];
    for (let i = 0; i < targets.length; i++) {
      let p = s.preview(a, targets[i], os[i] ?? -1, sc, m);
      rows.push({
        beat: i + 1,
        target: targets[i],
        outcome: os[i] ?? -1,
        realised: p.realised,
        wall: p.wall,
        cost: p.cost,
        reason: p.reason,
      });
      if (!p.ok) return { rows, complete: false };
      a = p.next;
    }
    return {
      rows,
      complete: a.tick === sc.haze.length,
      energy: a.energy,
      loss: a.loss,
      fault: a.fault,
    };
  };
  const uninterrupted = trace([]),
    recorded = trace(actual);
  let divergence = recorded.rows.findIndex(
    (r, i) => !s.equal(r.realised, uninterrupted.rows[i].realised),
  );
  let returnIndex =
    divergence < 0
      ? -1
      : recorded.rows.findIndex(
          (r, i) =>
            i > divergence &&
            s.equal(r.realised, uninterrupted.rows[i].realised),
        );
  const branches = [];
  for (let beat = 0; beat < targets.length; beat++) {
    const prior = beat ? uninterrupted.rows[beat - 1].realised : sc.home;
    for (let i = 0; i < prior.length; i++)
      if (targets[beat][i] !== prior[i]) {
        const os = Array(beat).fill(-1);
        os[beat] = i;
        branches.push({ stallAt: beat + 1, label: i, ...trace(os) });
      }
  }
  const planner = new s.Planner(sc, m),
    preferred = planner.result(s.openingPosition(sc));
  const difference = preferred.plan?.worst.path.findIndex(
    (r, i) => !s.equal(r.target, targets[i]),
  );
  return {
    recorded,
    uninterrupted,
    firstDivergence: divergence < 0 ? null : divergence + 1,
    firstReturn: returnIndex < 0 ? null : returnIndex + 1,
    availableContinuationsAtReturn:
      returnIndex < 0
        ? "Not applicable"
        : "Labelled poses coincide but stall allowance differs.",
    fixedBranches: branches,
    adaptiveWorst: preferred.plan?.worst,
    firstAdaptiveTargetDifference: difference < 0 ? null : difference + 1,
  };
}
function rehearsal(sc, commands) {
  let a = opening(sc, m),
    rows = [];
  for (const c of commands) {
    const actor =
        c.action === "record"
          ? "operator"
          : c.action === "publish"
            ? "critic"
            : "director",
      command = { ...c, version: a.version, key: "offline-" + (a.version + 1) };
    a = decide(a, command, actor);
    rows.push({
      version: a.version,
      actor,
      command,
      snapshot: a,
      scoreId: a.scoreId,
      modelId: a.modelId,
    });
  }
  return { score: sc.title, model: m.version, state: a, rows };
}
for (const [name, sc, commands] of [
  ["twins", sc1, require("../data/premiere.json")],
  ["ferryman", sc2, require("../data/encore.json")],
]) {
  const p = new s.Planner(sc, m),
    start = s.openingPosition(sc),
    result = p.result(start, true),
    verified = o.verify(sc, m, result.certificate, { optimal: true });
  save(name + "-certificate", result.certificate);
  save(name + "-analysis", {
    result: { ...result, certificate: undefined },
    verified,
    placements: s.staticPlacements(sc),
    fixed: fixed(sc, commands),
    greedy: s.greedy(start, sc, m),
    alternateModel: new s.Planner(
      sc,
      lighting.models.find((x) => x.kind === "constant"),
    ).result(start),
    offlineRehearsal: rehearsal(sc, commands),
  });
  console.log(
    name,
    "verified",
    verified.value,
    "independent states",
    verified.independently.states,
  );
}
const early = structuredClone(sc1);
early.cues[0].tick = 1;
const changed = structuredClone(sc2);
changed.cues[0].masks[0] = [...changed.cues[0].masks[0], 5];
for (const [name, sc] of [
  ["matinee", early],
  ["ferryman-challenge", changed],
]) {
  const p = new s.Planner(sc, m),
    start = s.openingPosition(sc),
    result = p.result(start, true);
  save(name + "-score", sc);
  save(name + "-certificate", result.certificate);
  const verified = o.verify(sc, m, result.certificate, { optimal: true });
  const concession = s.propose(sc, m);
  save(name + "-analysis", {
    placements: s.staticPlacements(sc),
    uninterrupted: new s.Planner(sc, m, false).result(start),
    guaranteed: { ...result, certificate: undefined },
    verified,
    concession,
  });
  if (concession.possible) {
    save(name + "-revised-score", concession.score);
    const cert = new s.Planner(concession.score, m).certificate(
      s.openingPosition(concession.score),
    );
    save(name + "-revised-certificate", cert);
    assert(o.verify(concession.score, m, cert, { optimal: true }).valid);
  }
  console.log(name, "verified", verified.value, "concession", concession.edits);
}
const tamper = JSON.parse(fs.readFileSync("evidence/twins-certificate.json"));
tamper.entries[tamper.root].outcomes.pop();
let rejection;
try {
  o.verify(sc1, m, tamper);
} catch (e) {
  rejection = e.message;
}
assert(rejection);
save("tamper", {
  rejected: true,
  alteration: "Removed the last outcome from opening decision",
  firstRejectedClaim: rejection,
});
save("caretaker", s.caretaker());
