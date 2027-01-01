// Deliberately independent of src/stage.ts. Integer midpoint collision check:
// unit axis-aligned motions can intersect at an integral endpoint or half-time.
const assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const xyz = (n) => [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9)];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uniq = (a) => [...new Set(a)].sort((a, b) => a - b);
const lex = (a, b) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++)
    if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};
const id = (v) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify(v))
    .digest("hex")
    .slice(0, 16);
const shadows = (cells) =>
  [0, 1, 2, 3].map((k) =>
    uniq(
      cells.map((n) => {
        const [x, y, z] = xyz(n);
        return [x + 3 * z, y + 3 * z, x + 3 * y, x + y + 5 * z][k];
      }),
    ),
  );
const distance = (a, b) =>
  xyz(a)
    .map((v, i) => Math.abs(v - xyz(b)[i]))
    .reduce((a, b) => a + b, 0);
function geometry(a, b, s) {
  if (
    !Array.isArray(b) ||
    a.length !== b.length ||
    b.some(
      (v) => !Number.isInteger(v) || v < 0 || v > 17 || s.blocked.includes(v),
    ) ||
    new Set(b).size !== b.length
  )
    return false;
  if (
    b.filter((v, i) => v !== a[i]).length > 2 ||
    b.some((v, i) => distance(a[i], v) > 1)
  )
    return false;
  for (let i = 0; i < a.length; i++)
    for (let j = i + 1; j < a.length; j++) {
      const A = xyz(a[i]),
        B = xyz(b[i]),
        C = xyz(a[j]),
        D = xyz(b[j]);
      if (A.every((v, k) => v + B[k] === C[k] + D[k])) return false;
    }
  return true;
}
function targets(a, s) {
  const list = [];
  function build(b, m) {
    const i = b.length;
    if (i === a.length) {
      if (geometry(a, b, s)) list.push(b);
      return;
    }
    for (let v = 0; v < 18; v++)
      if (
        !b.includes(v) &&
        distance(a[i], v) <= 1 &&
        m + Number(v !== a[i]) <= 2 &&
        !s.blocked.includes(v)
      )
        build([...b, v], m + Number(v !== a[i]));
  }
  build([], 0);
  return list;
}
function outcomes(a, b, fault) {
  return [-1, ...(fault ? [] : b.flatMap((v, i) => (v !== a[i] ? [i] : [])))];
}
function predict(f, m) {
  if (m.kind === "constant") return m.constant;
  if (m.kind === "table") {
    const key = [
      Math.min(4, Math.floor(f.contrast / 20)),
      Math.min(4, Math.floor(f.focus / 25)),
      Math.min(4, Math.floor(f.haze / 6)),
    ].join(":");
    return m.bins[key] ?? m.fallback;
  }
  const [b, c, d, h] = m.w;
  return (
    1 /
    (1 +
      Math.exp(
        -(b + (c * f.contrast) / 100 + (d * f.focus) / 100 + (h * f.haze) / 25),
      ))
  );
}
const stateKey = (a) => [a.tick, +a.fault, ...a.cells].join(":");
function transition(a, b, o, s, m) {
  if (
    !geometry(a.cells, b, s) ||
    !outcomes(a.cells, b, a.fault).includes(o) ||
    a.tick >= s.haze.length
  )
    return null;
  const c = b.map((v, i) => (i === o ? a.cells[i] : v));
  if (!geometry(a.cells, c, s)) return null;
  const old = shadows(a.cells)[3],
    now = shadows(c),
    visible = uniq([...old, ...now[3]]);
  if (s.seal.every((p) => visible.includes(p))) return null;
  const tick = a.tick + 1,
    cue = s.cues.find((c) => c.tick === tick);
  if (cue && !cue.masks.every((x, i) => same(uniq(x), now[i]))) return null;
  if (tick === s.haze.length && !same(c, s.home)) return null;
  const requested = b.reduce(
    (e, v, i) =>
      e + (v === a.cells[i] ? 0 : xyz(v)[2] === xyz(a.cells[i])[2] ? 1 : 2),
    0,
  );
  const features = {
    contrast: 20 * now[3].filter((p) => !old.includes(p)).length,
    focus: 100 - 20 * c.filter((v, i) => v !== a.cells[i]).length,
    haze: s.haze[a.tick],
  };
  return {
    state: { cells: c, tick, fault: a.fault || o >= 0 },
    cost: [requested, Math.floor(1000 * (1 - predict(features, m)) + 0.5)],
  };
}
const opening = (s) => ({ cells: s.home, tick: 0, fault: false });
function optimum(s, m, { robust = true, withStates = false } = {}) {
  const memo = new Map(),
    cache = new Map();
  // Independent necessary bound to home, plus exact cue lookup by projection.
  const possibleCue = new Map();
  for (const cue of s.cues) {
    const poses = [];
    function enumerate(a) {
      if (a.length === s.home.length) {
        if (cue.masks.every((v, i) => same(uniq(v), shadows(a)[i])))
          poses.push(a);
        return;
      }
      for (let v = 0; v < 18; v++)
        if (!a.includes(v) && !s.blocked.includes(v)) enumerate([...a, v]);
    }
    enumerate([]);
    possibleCue.set(cue.tick, poses);
  }
  function solve(a) {
    const k = stateKey(a);
    if (memo.has(k)) return memo.get(k);
    let result = null,
      rem = s.haze.length - a.tick;
    const canReach = (b, beats) => {
      const d = a.cells.map((v, i) => distance(v, b[i]));
      return (
        Math.max(...d) <= beats && d.reduce((x, y) => x + y, 0) <= 2 * beats
      );
    };
    const next = s.cues.find((c) => c.tick > a.tick);
    if (
      !canReach(s.home, rem) ||
      (next &&
        !possibleCue
          .get(next.tick)
          .some((b) => canReach(b, next.tick - a.tick)))
    ) {
      memo.set(k, null);
      return null;
    }
    if (!rem) {
      result = same(a.cells, s.home) ? { value: [0, 0], target: [] } : null;
      memo.set(k, result);
      return result;
    }
    const pose = a.cells.join(",");
    if (!cache.has(pose)) cache.set(pose, targets(a.cells, s));
    for (const b of cache.get(pose)) {
      let worst = [-1, -1],
        ok = true;
      for (const o of robust ? outcomes(a.cells, b, a.fault) : [-1]) {
        const t = transition(a, b, o, s, m),
          tail = t && solve(t.state);
        if (!tail) {
          ok = false;
          break;
        }
        const pair = t.cost.map((v, i) => v + tail.value[i]);
        if (lex(pair, worst) > 0) worst = pair;
      }
      if (
        ok &&
        (!result ||
          lex(worst, result.value) < 0 ||
          (lex(worst, result.value) === 0 && lex(b, result.target) < 0))
      )
        result = { value: worst, target: b };
    }
    memo.set(k, result);
    return result;
  }
  const root = solve(opening(s));
  return { root, states: memo.size, ...(withStates ? { values: memo } : {}) };
}
function verify(s, m, cert, { optimal = false } = {}) {
  assert.equal(cert.scoreId, id(s), "score identity");
  assert.equal(cert.modelId, id(m), "model identity");
  assert.equal(cert.root, stateKey(opening(s)), "root must be the opening");
  assert(
    !s.seal.every((p) => shadows(s.home)[3].includes(p)),
    "opening breach",
  );
  const visited = new Map(),
    active = new Set();
  function check(key, a) {
    assert.equal(key, stateKey(a), "incorrect state key");
    assert(!active.has(key), "cycle");
    if (visited.has(key)) return visited.get(key);
    const e = cert.entries[key];
    assert(e, "missing entry " + key);
    assert(
      same(e.state.cells, a.cells) &&
        e.state.tick === a.tick &&
        e.state.fault === a.fault,
      "state mismatch " + key,
    );
    active.add(key);
    let value;
    if (e.success) {
      assert.equal(a.tick, s.haze.length, "early success " + key);
      assert(same(a.cells, s.home), "wrong labelled home");
      assert.deepEqual(e.value, [0, 0]);
      value = [0, 0];
    } else if (e.losing) {
      assert(
        a.tick < s.haze.length || !same(a.cells, s.home),
        "false terminal failure",
      );
      const all = targets(a.cells, s);
      if (a.tick < s.haze.length) {
        assert.equal(
          e.rejections.length,
          all.length,
          "missing geometric instruction " + key,
        );
        const seen = new Set();
        for (const r of e.rejections) {
          assert(
            all.some((t) => same(t, r.target)) &&
              !seen.has(JSON.stringify(r.target)),
            "unknown or duplicate instruction",
          );
          seen.add(JSON.stringify(r.target));
          assert(
            outcomes(a.cells, r.target, a.fault).includes(r.outcome),
            "not a permitted witness",
          );
          const t = transition(a, r.target, r.outcome, s, m);
          if (t) {
            assert(r.next, "missing losing successor");
            assert.equal(check(r.next, t.state), null, "witness actually wins");
          } else assert(r.reason, "missing immediate violation");
        }
      }
      value = null;
    } else {
      assert(a.tick < s.haze.length, "internal entry after close");
      assert(geometry(a.cells, e.target, s), "illegal target at " + key);
      const os = outcomes(a.cells, e.target, a.fault);
      assert.equal(e.outcomes.length, os.length, "absent outcomes at " + key);
      assert.deepEqual(
        e.outcomes.map((x) => x.outcome).sort((a, b) => a - b),
        os.sort((a, b) => a - b),
        "outcome set mismatch",
      );
      value = [-1, -1];
      for (const row of e.outcomes) {
        const t = transition(a, e.target, row.outcome, s, m);
        assert(t, "illegal successor " + key);
        assert.deepEqual(row.cost, t.cost, "immediate cost mismatch");
        const tail = check(row.next, t.state);
        assert(tail, "winning entry has losing outcome");
        const pair = t.cost.map((v, i) => v + tail[i]);
        if (lex(pair, value) > 0) value = pair;
      }
      assert.deepEqual(e.value, value, "minimax recorded value mismatch");
    }
    active.delete(key);
    visited.set(key, value);
    return value;
  }
  const value = check(cert.root, opening(s));
  assert.equal(
    visited.size,
    Object.keys(cert.entries).length,
    "unreachable certificate claims",
  );
  if (value) {
    assert(cert.worst?.path, "missing worst path");
    let a = opening(s),
      total = [0, 0];
    for (const row of cert.worst.path) {
      assert(
        same(cert.entries[stateKey(a)].target, row.target),
        "worst path target mismatch",
      );
      const t = transition(a, row.target, row.outcome, s, m);
      assert(t, "worst path illegal");
      assert.deepEqual(
        row.cells,
        t.state.cells,
        "worst path realised pose mismatch",
      );
      assert.deepEqual(row.cost, t.cost, "worst path cost mismatch");
      assert.equal(row.tick, t.state.tick, "worst path beat mismatch");
      total = total.map((v, i) => v + t.cost[i]);
      a = t.state;
    }
    assert.equal(a.tick, s.haze.length);
    assert.deepEqual(total, value, "worst path does not attain value");
  }
  const independently = optimal ? optimum(s, m, { withStates: true }) : null;
  if (independently) {
    assert.deepEqual(value, independently.root?.value ?? null, "not optimal");
    if (value)
      for (const [key, entry] of Object.entries(cert.entries)) {
        const v = independently.values.get(key);
        assert(v, "policy state not reached by independent exhaustive search");
        assert.deepEqual(
          entry.value,
          v.value,
          "nonoptimal state value at " + key,
        );
        if (!entry.success)
          assert.deepEqual(
            entry.target,
            v.target,
            "tie-break or nonoptimal target at " + key,
          );
      }
    delete independently.values;
  }
  return { valid: true, value, entries: visited.size, independently };
}
module.exports = {
  xyz,
  geometry,
  shadows,
  targets,
  outcomes,
  transition,
  opening,
  optimum,
  verify,
  predict,
};
