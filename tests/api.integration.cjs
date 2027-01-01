const { test, before } = require("node:test"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const bases = [
    process.env.BASE_URL || "http://127.0.0.1:3000",
    process.env.BASE_URL_2,
  ].filter(Boolean),
  prefix = "it-" + Date.now().toString(36);
let director,
  operator,
  critic,
  version = 0;
async function req(path, token, body, base = bases[0]) {
  const r = await fetch(base + "/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: token ? "Bearer " + token : "",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: r.status,
    data: await r.json(),
    node: r.headers.get("x-node"),
    rid: r.headers.get("x-request-id"),
  };
}
async function login(role) {
  const r = await req("login", null, {
    name: role,
    password: process.env[role.toUpperCase() + "_PASSWORD"] || role + "-local",
  });
  assert.equal(r.status, 201);
  return r.data.token;
}
const make = (a, v, extra = {}) => ({
    action: a,
    version: v,
    key: crypto.randomUUID(),
    ...extra,
  }),
  url = "api/show/" + prefix;
before(async () => {
  [director, operator, critic] = await Promise.all(
    ["director", "operator", "critic"].map(login),
  );
});
test("missing credentials 401", async () =>
  assert.equal((await req(url)).status, 401));
test("wrong password 401", async () =>
  assert.equal(
    (
      await req("login", null, {
        name: "director",
        password: "definitely-wrong",
      })
    ).status,
    401,
  ));
test("unknown properties 400", async () =>
  assert.equal(
    (await req(url, director, { ...make("open", 0), xyz: 42 })).status,
    400,
  ));
test("denied authority 403 across replicas", async () =>
  assert.equal(
    (await req(url, critic, make("open", 0), bases.at(-1))).status,
    403,
  ));
test("opening and replay original response", async () => {
  const c = make("open", 0);
  const r = await req(url, director, c);
  assert.equal(r.status, 201);
  assert.equal(r.data.version, 1);
  assert(r.rid);
  const again = await req(url, director, c, bases.at(-1));
  assert.deepEqual(again.data, r.data);
  assert.equal(
    (await req(url, director, { ...c, evidence: "different" })).status,
    409,
  );
  version = 1;
});
let queue;
test("competing versioned queues accept exactly one", async () => {
  const plan = await req(url + "/plan", director);
  const target = plan.data.plan.target;
  const c1 = make("queue", 1, { target }),
    c2 = make("queue", 1, { target });
  const rs = await Promise.all([
    req(url, director, c1),
    req(url, director, c2, bases.at(-1)),
  ]);
  assert.deepEqual(rs.map((r) => r.status).sort(), [201, 409]);
  queue = rs[0].status === 201 ? c1 : c2;
  version = 2;
});
test("historic pending receipt is read by either replica", async () => {
  const latest = await req(url, critic);
  assert.equal(latest.data.phase, "Pending");
  for (const base of bases) {
    assert.equal(
      (await req(url + "?at=1", critic, undefined, base)).data.phase,
      "Live",
    );
    assert.deepEqual(
      (await req(url + "?at=2", critic, undefined, base)).data.pending,
      queue.target,
    );
  }
});
test("private preview never mutates stage", async () => {
  const r = await req(url + "/check", critic, {
    target: queue.target,
    stall: -1,
  });
  assert.equal(r.status, 201);
  assert.equal(r.data.ok, true);
  assert.equal((await req(url, critic)).data.version, 2);
});
test("pending cannot be replaced", async () =>
  assert.equal(
    (await req(url, director, make("queue", 2, { target: queue.target })))
      .status,
    409,
  ));
test("operator records and replay queue returns original Pending", async () => {
  const r = await req(
    url,
    operator,
    make("record", 2, { stall: -1 }),
    bases.at(-1),
  );
  assert.equal(r.status, 201);
  assert.equal(r.data.version, 3);
  assert.equal(r.data.tick, 1);
  const replay = await req(url, director, queue);
  assert.equal(replay.data.version, 2);
  assert.equal(replay.data.phase, "Pending");
  version = 3;
});
test("latest history and invalid version", async () => {
  assert.equal((await req(url, critic)).data.version, 3);
  assert.equal((await req(url + "?at=2", critic)).data.version, 2);
  assert.equal((await req(url + "?at=99", critic)).status, 400);
  assert.equal((await req(url + "/events", critic)).data.length, 3);
});
test("invalid record payload fails and leaves journal unchanged", async () => {
  assert.equal(
    (
      await req(
        url,
        operator,
        make("record", 3, { stall: -1, target: [1, 2, 3] }),
      )
    ).status,
    400,
  );
  assert.equal((await req(url + "/events", critic)).data.length, 3);
});
test("deployed predictor agrees with recorded offline predictions", async () => {
  for (const row of require("../evidence/lighting.json").examples) {
    const r = await req("api/predict", critic, row.input);
    assert.equal(r.status, 201);
    assert(Math.abs(r.data.p - row.p) < 1e-12);
  }
});
test("sign-out revokes session across replicas", async () => {
  const t = await login("critic");
  assert.equal((await req("api/logout", t, {})).status, 201);
  assert.equal((await req(url, t, undefined, bases.at(-1))).status, 401);
});
test("separate drafts preserve original and link revision", async () => {
  let sc = structuredClone(require("../data/orbit.json"));
  sc.cues[0].tick = 1;
  const pid = prefix + "-draft",
    rid = prefix + "-revision";
  const a = await req("api/show/" + pid + "/draft", director, { score: sc });
  assert.equal(a.status, 201);
  assert.equal(
    (await req("api/show/" + pid, critic)).data.score.cues[0].tick,
    1,
  );
  const p = await req("api/score/concession", director, { score: sc });
  assert(p.data.possible);
  const rev = await req(
    "api/show/" + rid,
    director,
    make("open", 0, { score: p.data.score, parent: pid }),
  );
  assert.equal(rev.status, 201);
  assert.equal(rev.data.parent, pid);
  assert.equal((await req("api/show/" + pid, critic)).data.version, 0);
});
test("expired signed session denied across replicas", async () => {
  if (!process.env.JWT_SECRET) return;
  const jwt = require("jsonwebtoken");
  const expired = jwt.sign({}, process.env.JWT_SECRET, {
    issuer: "parallax",
    audience: "console",
    subject: "critic",
    jwtid: crypto.randomUUID(),
    expiresIn: -1,
  });
  assert.equal((await req(url, expired, undefined, bases.at(-1))).status, 401);
});
