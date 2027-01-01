import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Provider, useSelector, useDispatch } from "react-redux";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import "./style.css";
const letters = ["A", "B", "C", "D"],
  screens = ["East", "West", "Roof", "Salt wall"];
const desk = createSlice({
  name: "stage",
  initialState: { show: null, events: [] },
  reducers: {
    load: (s, a) => ({ ...s, ...a.payload }),
    clear: () => ({ show: null, events: [] }),
  },
});
const store = configureStore({ reducer: desk.reducer });
const label = (o) => (o < 0 ? "Full execution" : "Stall " + letters[o]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const coords = (n) => [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9)];
const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString() : "—");
const file = (name, data) => {
  const u = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
};
function Grid({
  name,
  pixels = [],
  width = 3,
  height = 2,
  guide = [],
  cells,
  offset = 0,
  blocked = [],
  onSelect,
  selected,
  ray = {},
  fresh = [],
  persist = [],
  both = [],
  removed = [],
}) {
  return (
    <div className="grid-unit">
      <div className="grid-title">
        <strong>{name}</strong>
        <span>
          {width} × {height}
        </span>
      </div>
      <div
        className="pixel-grid"
        style={{ gridTemplateColumns: `repeat(${width}, minmax(0,1fr))` }}
      >
        {Array.from({ length: width * height }, (_, i) => {
          const p = i + offset,
            occupied = pixels.includes(p),
            k = cells?.indexOf(p),
            ghost = guide.includes(p),
            active = selected === p,
            cls = [
              occupied ? "occupied" : "",
              ghost ? "cue" : "",
              blocked.includes(p) ? "blocked" : "",
              active ? "selected" : "",
              fresh.includes(p) ? "fresh" : "",
              persist.includes(p) ? "persist" : "",
              both.includes(p) ? "both" : "",
              removed.includes(p) ? "removed" : "",
            ].join(" ");
          return (
            <button
              type="button"
              key={p}
              className={cls}
              title={`${name} ${p}${ray[p]?.length ? " · cubes " + ray[p].join(", ") : ""}`}
              aria-label={`${name} ${p}${occupied ? " dark" : ""}${blocked.includes(p) ? " blocked" : ""}`}
              onClick={() => onSelect?.(p, k)}
            >
              {cells && k >= 0 ? (
                <span className={"cube cube-" + k}>{letters[k]}</span>
              ) : (
                <span>{p}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
function Login({
  role,
  setRole,
  id,
  setId,
  pass,
  setPass,
  busy,
  error,
  onLogin,
}) {
  return (
    <div className="login-shell">
      <section className="login-scene">
        <div className="wordmark">
          <span className="mark">◫</span> PARALLAX
        </div>
        <div className="scene-content">
          <p className="eyebrow">THE SHADOW STUDIO</p>
          <h1>
            Three stories.
            <br />
            One stage.
          </h1>
          <p>
            Rehearse the tower, inspect every audience view, and protect the
            fourth wall.
          </p>
          <div className="scene-stage">
            {[0, 1].map((z) => (
              <Grid
                key={z}
                name={z ? "Upper level" : "Ground level"}
                height={3}
                offset={9 * z}
                pixels={[0, 2, 16]}
                cells={[0, 2, 16]}
                blocked={[4, 9]}
              />
            ))}
          </div>
          <div className="scene-caption">
            <span className="legend-dot" />
            <span>Labelled cubes · independent audience projections</span>
          </div>
        </div>
        <footer>Production control · CS-301L</footer>
      </section>
      <section className="login-panel">
        <div className="login-inner">
          <div className="eyebrow">SECURE DESK ACCESS</div>
          <h2>Enter the studio</h2>
          <p>Choose your assigned desk and the shared show.</p>
          <form onSubmit={onLogin}>
            <label>
              Desk
              <select
                aria-label="Desk"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                {["director", "operator", "critic"].map((r) => (
                  <option key={r} value={r}>
                    {r[0].toUpperCase() + r.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Access phrase
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                required
                autoComplete="current-password"
              />
            </label>
            <label>
              Show identifier
              <input
                value={id}
                onChange={(e) => setId(e.target.value)}
                required
                pattern="(?:[a-z0-9]|-){1,40}"
              />
            </label>
            <button className="primary full" disabled={busy}>
              {busy ? "Signing in…" : "Enter studio"}
            </button>
          </form>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          <div className="desk-hint">
            <strong>
              {role === "director"
                ? "Director"
                : role === "operator"
                  ? "Operator"
                  : "Critic"}
            </strong>
            <span>
              {role === "director"
                ? "Plan, queue and submit a guaranteed performance."
                : role === "operator"
                  ? "Receive queued instructions and record the actual outcome."
                  : "Inspect journal evidence and publish a completed performance."}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
function Branch({ cert }) {
  const [key, K] = useState(cert.root),
    [history, H] = useState([]);
  const e = cert.entries[key];
  if (!e) return null;
  return (
    <div className="branch">
      <div className="inline spread">
        <h3>Policy branch</h3>
        <button
          className="subtle"
          disabled={!history.length}
          onClick={() => {
            K(history.at(-1));
            H(history.slice(0, -1));
          }}
        >
          ← Previous state
        </button>
      </div>
      <div className="branch-meta">
        <span>Beat {e.state.tick}</span>
        <span>{e.state.fault ? "Stall consumed" : "Stall available"}</span>
        <span>
          {e.state.cells.map((v, i) => letters[i] + ":" + v).join(" · ")}
        </span>
      </div>
      {e.success ? (
        <p className="status good">Closing pose certified.</p>
      ) : e.losing ? (
        <>
          <p className="status bad">
            Losing decision · {e.rejections?.length ?? 0} geometric targets
            rejected
          </p>
          <div className="scroll-list">
            {e.rejections?.map((r, i) => (
              <div key={i} className="line">
                <code>{r.target.join(", ")}</code>
                <span>
                  {label(r.outcome)} — {r.reason || "losing continuation"}
                </span>
                {r.next && (
                  <button
                    onClick={() => {
                      H([...history, key]);
                      K(r.next);
                    }}
                  >
                    Inspect
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="target-callout">
            <span>Preferred target</span>
            <strong>{e.target.join("  /  ")}</strong>
            <span>Guaranteed {e.value.join(" energy / ")} loss</span>
          </div>
          <div className="branch-options">
            {e.outcomes.map((o) => (
              <button
                key={o.outcome}
                onClick={() => {
                  H([...history, key]);
                  K(o.next);
                }}
              >
                <strong>{label(o.outcome)}</strong>
                <span>Cost {o.cost.join(" / ")}</span>
                <span>Explore →</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
function Lab({ api, run, busy }) {
  const [lighting, L] = useState(null),
    [caretaker, C] = useState(null),
    [err, E] = useState("");
  useEffect(() => {
    Promise.all([api("api/lighting"), api("api/caretaker")])
      .then(([l, c]) => {
        L(l);
        C(c);
      })
      .catch((e) => E(e.message));
  }, []);
  return (
    <div className="content-stack">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">MODEL EVALUATION</div>
            <h2>Lighting laboratory</h2>
          </div>
          {lighting && (
            <span className="pill teal">Selected: {lighting.chosen}</span>
          )}
        </div>
        {err && <p className="alert">{err}</p>}
        {lighting ? (
          <>
            <p>
              Sessions 1–75 fit · 76–90 selection · 91–140 final evaluation. The
              final test sessions were not used to select the model.
            </p>
            <div className="metrics three">
              {lighting.final.map((m) => (
                <div key={m.kind}>
                  <span>{m.kind === "table" ? "Smoothed lookup" : m.kind}</span>
                  <strong>{m.brier.toFixed(4)}</strong>
                  <small>Brier loss · {m.n} examples</small>
                </div>
              ))}
            </div>
            <h3>Predicted vs observed visibility</h3>
            <div className="calibration">
              {lighting.final
                .find((m) => m.kind === lighting.chosen)
                .bands.map((b, i) => (
                  <div key={i}>
                    <span>
                      {b.lower.toFixed(1)}–{b.upper.toFixed(1)}
                    </span>
                    <div className="bar-pair">
                      {b.empty ? (
                        <small>Empty band</small>
                      ) : (
                        <>
                          <i style={{ width: b.predicted * 100 + "%" }} />
                          <i style={{ width: b.observed * 100 + "%" }} />
                        </>
                      )}
                    </div>
                    <small>{b.n} observations</small>
                  </div>
                ))}
            </div>
            <div className="legend">
              <span>
                <i className="swatch predicted" /> Predicted
              </span>
              <span>
                <i className="swatch observed" /> Observed
              </span>
            </div>
            <p>
              Worst evaluation session:{" "}
              <strong>{lighting.poorSession.batch}</strong> · Brier{" "}
              {lighting.poorSession.brier.toFixed(4)}.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Band</th>
                    <th>N</th>
                    <th>Predicted</th>
                    <th>Observed</th>
                  </tr>
                </thead>
                <tbody>
                  {lighting.final
                    .find((m) => m.kind === lighting.chosen)
                    .bands.map((b) => (
                      <tr key={b.lower}>
                        <td>
                          {b.lower.toFixed(1)}–{b.upper.toFixed(1)}
                        </td>
                        <td>{b.n}</td>
                        <td>
                          {b.empty
                            ? "Empty"
                            : (b.predicted * 100).toFixed(1) + "%"}
                        </td>
                        <td>
                          {b.empty
                            ? "Empty"
                            : (b.observed * 100).toFixed(1) + "%"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <details>
              <summary>Inspect worst session calibration</summary>
              {lighting.poorSession.bands
                .filter((b) => !b.empty)
                .map((b) => (
                  <p key={b.lower}>
                    Band {b.lower}–{b.upper}: predicted{" "}
                    {(b.predicted * 100).toFixed(1)}%, observed{" "}
                    {(b.observed * 100).toFixed(1)}% ({b.n} observations)
                  </p>
                ))}
            </details>
            <button onClick={() => file("lighting-evaluation.json", lighting)}>
              Export lighting evidence
            </button>
          </>
        ) : (
          <p>Loading evaluation…</p>
        )}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">PRIVATE EXPERIMENT</div>
            <h2>The caretaker’s photograph</h2>
          </div>
        </div>
        {caretaker && (
          <>
            <div className="experiment">
              {[
                ["Frame 0", caretaker.frames[0]],
                ["Frame 1", caretaker.frames[1]],
                ["Full execution • exposure", caretaker.full.visible],
                ["Stall A • exposure", caretaker.stall.visible],
              ].map(([n, p]) => (
                <Grid
                  key={n}
                  name={n}
                  pixels={p}
                  width={5}
                  guide={caretaker.seal}
                />
              ))}
            </div>
            <p>{caretaker.explanation}</p>
            <div className="callout">
              Fourth-wall pixel = x + y + 5z. The wall remembers the previous
              frame for one beat.
            </div>
          </>
        )}
      </section>
    </div>
  );
}
function Workshop({ score, api, run, busy, role, id, changeShow }) {
  const [input, I] = useState(JSON.stringify(score, null, 2)),
    [result, R] = useState(null),
    [proposal, P] = useState(null),
    [draft, D] = useState(id + "-draft"),
    [revised, U] = useState(id + "-revision"),
    [saved, S] = useState(false);
  function parsed() {
    try {
      return JSON.parse(input);
    } catch {
      throw Error("Invalid JSON — check the syntax.");
    }
  }
  async function saveDraft() {
    await api("api/show/" + draft + "/draft", { score: parsed() });
    S(true);
  }
  return (
    <div className="content-stack">
      <section className="panel">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">SCORE WORKSHOP</div>
            <h2>Inspect or revise a script</h2>
          </div>
          <button
            onClick={() => {
              I(JSON.stringify(score, null, 2));
              R(null);
              P(null);
              S(false);
            }}
          >
            Reset editor
          </button>
        </div>
        <p>
          Validation is private. It never changes the live performance. Create a
          separate draft when you want to preserve an edited score.
        </p>
        <div className="two-columns">
          <label>
            Score JSON
            <textarea
              rows={19}
              className="code-input"
              value={input}
              onChange={(e) => {
                I(e.target.value);
                R(null);
                P(null);
                S(false);
              }}
            />
          </label>
          <div>
            <div className="button-group">
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(async () =>
                    R(
                      await api("api/score/validate?certificate=1", {
                        score: parsed(),
                      }),
                    ),
                  )
                }
              >
                Validate & analyse
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () =>
                    P(await api("api/score/concession", { score: parsed() })),
                  )
                }
              >
                Find minimum concession
              </button>
            </div>
            {result &&
              (result.errors?.length ? (
                <div className="alert">{result.errors.join("; ")}</div>
              ) : (
                <>
                  <div className="metrics two">
                    <div>
                      <span>Uninterrupted</span>
                      <strong>
                        {result.uninterrupted.plan ? "Possible" : "Impossible"}
                      </strong>
                    </div>
                    <div>
                      <span>Guaranteed</span>
                      <strong>
                        {result.guaranteed.plan ? "Possible" : "Impossible"}
                      </strong>
                    </div>
                  </div>
                  <h3>Static placement counts</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Beat</th>
                        <th>Sets</th>
                        <th>Assignments</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.placements.map((p) => (
                        <tr key={p.tick}>
                          <td>{p.tick}</td>
                          <td>{p.occupiedSets}</td>
                          <td>{p.labelledAssignments}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {result.guaranteed.certificate && (
                    <button
                      onClick={() =>
                        file(
                          "score-certificate.json",
                          result.guaranteed.certificate,
                        )
                      }
                    >
                      Export certificate
                    </button>
                  )}
                </>
              ))}
            {proposal && (
              <div className="proposal">
                <h3>
                  {proposal.possible
                    ? proposal.edits.length + " pixel toggles"
                    : "No proposal"}
                </h3>
                {proposal.possible ? (
                  <>
                    <p>
                      Checked {proposal.tested} candidate scores · guaranteed
                      pair {proposal.value.join(" / ")}
                    </p>
                    <ul>
                      {proposal.edits.map(([t, s, p]) => (
                        <li key={[t, s, p].join("-")}>
                          Beat {t} · {screens[s]} · pixel {p}
                        </li>
                      ))}
                    </ul>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Beat / screen</th>
                            <th>Submitted</th>
                            <th>Revised</th>
                          </tr>
                        </thead>
                        <tbody>
                          {proposal.score.cues.flatMap((c, i) =>
                            c.masks.flatMap((m, k) =>
                              proposal.edits.some(
                                (e) => e[0] === c.tick && e[1] === k,
                              )
                                ? [
                                    <tr key={c.tick + "-" + k}>
                                      <td>
                                        {c.tick} / {screens[k]}
                                      </td>
                                      <td>
                                        {JSON.parse(input).cues[i].masks[
                                          k
                                        ].join(", ")}
                                      </td>
                                      <td>{m.join(", ")}</td>
                                    </tr>,
                                  ]
                                : [],
                            ),
                          )}
                        </tbody>
                      </table>
                    </div>
                    <button
                      onClick={() => file("revised-score.json", proposal.score)}
                    >
                      Download revised script
                    </button>
                  </>
                ) : (
                  <p>{proposal.reason}</p>
                )}
              </div>
            )}
            {role === "director" && (
              <div className="revision">
                <label>
                  Private draft identifier
                  <input
                    value={draft}
                    onChange={(e) => {
                      D(e.target.value);
                      S(false);
                    }}
                  />
                </label>
                <button disabled={busy || saved} onClick={() => run(saveDraft)}>
                  {saved ? "Draft preserved" : "Save private draft"}
                </button>
                {proposal?.possible && saved && (
                  <>
                    <label>
                      New revision identifier
                      <input
                        value={revised}
                        onChange={(e) => U(e.target.value)}
                      />
                    </label>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await api("api/show/" + revised, {
                            action: "open",
                            score: proposal.score,
                            parent: draft,
                            version: 0,
                            key: crypto.randomUUID(),
                          });
                          changeShow(revised);
                        })
                      }
                    >
                      Accept & open linked revision
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
function Studio() {
  const dispatch = useDispatch(),
    { show: s, events } = useSelector((x) => x);
  const [role, R] = useState("director"),
    [pass, P] = useState(""),
    [id, I] = useState("premiere"),
    [token, T] = useState(""),
    [error, E] = useState(""),
    [at, A] = useState(""),
    [target, D] = useState(""),
    [outcome, O] = useState(-1),
    [pv, V] = useState(null),
    [plan, F] = useState(null),
    [busy, B] = useState(false),
    [tab, Q] = useState("Studio"),
    [cube, C] = useState(null),
    [pixel, G] = useState(null),
    [remove, M] = useState(false),
    [notice, N] = useState(""),
    [node, J] = useState(""),
    [analysis, Z] = useState(null);
  const retry = useRef(null),
    path = "api/show/" + id,
    query = at === "" ? "" : "?at=" + at;
  async function api(url, body) {
    let r;
    try {
      r = await fetch("/" + url, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body && JSON.stringify(body),
      });
    } catch (e) {
      throw Error(
        "Network connection interrupted. Retry the same decision after reconnecting.",
      );
    }
    J(r.headers.get("X-Node") || "");
    const d = await r.json();
    if (!r.ok) {
      if (r.status === 401 && token) {
        T("");
        dispatch(desk.actions.clear());
      }
      const e = Error(
        Array.isArray(d.message)
          ? d.message.join("; ")
          : d.message || r.statusText,
      );
      e.status = r.status;
      throw e;
    }
    return d;
  }
  async function run(fn) {
    B(true);
    E("");
    N("");
    try {
      await fn();
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function refresh() {
    const [show, events] = await Promise.all([
      api(path + query),
      api(path + "/events"),
    ]);
    dispatch(desk.actions.load({ show, events }));
  }
  useEffect(() => {
    if (!token) return;
    run(refresh);
    const timer = setInterval(() => refresh().catch((e) => E(e.message)), 5000);
    return () => clearInterval(timer);
  }, [token, id, at]);
  const score = s?.score;
  function changeShow(v) {
    I(v);
    A("");
    F(null);
    V(null);
    Z(null);
    Q("Studio");
    dispatch(desk.actions.clear());
  }
  function parsed() {
    const a = target.trim()
      ? target.trim().split(/[ ,]+/).map(Number)
      : s.cells;
    if (a.length !== s.cells.length || !a.every(Number.isInteger))
      throw Error("Enter one integer cell for each label.");
    return a;
  }
  async function commit(action, extra = {}) {
    const meaning = { action, version: s.version, ...extra };
    const sameRetry = retry.current && same(retry.current.meaning, meaning);
    const c = {
      ...meaning,
      key: sameRetry ? retry.current.key : crypto.randomUUID(),
    };
    retry.current = { meaning, key: c.key };
    try {
      const result = await api(path, c);
      retry.current = null;
      V(null);
      F(null);
      Z(null);
      N("Accepted · version " + result.version);
      await refresh();
    } catch (e) {
      if (e.status) retry.current = null;
      throw e;
    }
  }
  const command = (a, extra = {}) => run(() => commit(a, extra));
  const calc = (cert) =>
    run(async () => {
      const p = await api(
        path +
          "/plan?" +
          (at === "" ? "" : "at=" + at + "&") +
          (cert ? "certificate=1" : ""),
      );
      F(p);
      if (p.plan?.target.length) D(p.plan.target.join(", "));
    });
  const logout = () =>
    run(async () => {
      try {
        await api("api/logout", {});
      } finally {
        T("");
        dispatch(desk.actions.clear());
        F(null);
        V(null);
        A("");
        Q("Studio");
      }
    });
  if (!token)
    return (
      <Login
        role={role}
        setRole={R}
        id={id}
        setId={I}
        pass={pass}
        setPass={P}
        busy={busy}
        error={error}
        onLogin={(e) => {
          e.preventDefault();
          run(async () => {
            const d = await api("login", { name: role, password: pass });
            T(d.token);
            P("");
          });
        }}
      />
    );
  if (!s)
    return (
      <div className="loading">
        <h2>Opening the studio…</h2>
        <p>{error}</p>
        <button onClick={logout}>Sign out</button>
      </div>
    );
  const display = s,
    wall = s.wall,
    selectCube = (i) => {
      C(cube === i ? null : i);
      G(null);
    },
    selectPixel = (screen, p) => {
      G([screen, p]);
      C(null);
    },
    rayLabels = pixel
      ? pixel[0] === 3
        ? [
            ...(wall.currentRays[pixel[1]] || []),
            ...(wall.previousRays[pixel[1]] || []),
          ]
        : s.rays[pixel[0]][pixel[1]] || []
      : [],
    disabled = busy || at !== "";
  const chosen = plan && plan.version === s.version ? plan : null;
  const nav = ["Studio", "Evidence", "Score workshop", "Lighting lab"];
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="wordmark">
          <span className="mark">◫</span> PARALLAX
        </div>
        <div className="workspace">
          <span>PRODUCTION</span>
          <strong>{score.title}</strong>
          <small>{id}</small>
        </div>
        <nav>
          {nav.map((t, i) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => Q(t)}
            >
              <span aria-hidden="true" className="nav-icon">
                {["▦", "≡", "✎", "◉"][i]}
              </span>
              {t}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">{role[0].toUpperCase()}</div>
          <div>
            <strong>{role[0].toUpperCase() + role.slice(1)}</strong>
            <small>Authenticated desk</small>
          </div>
          <button title="Sign out" onClick={logout}>
            ↗
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <span>Workspace</span>
            <span className="breadcrumb">/</span>
            <strong>{tab}</strong>
          </div>
          <div className="inline">
            <span className="connection">
              <i /> {node || "Connected"}
            </span>
            <button className="subtle" onClick={() => run(refresh)}>
              Refresh
            </button>
          </div>
        </header>
        <div className="page">
          <div className="page-title">
            <div>
              <div className="eyebrow">LIVE PRODUCTION / {id}</div>
              <h1>{tab === "Studio" ? score.title : tab}</h1>
            </div>
            <div className="inline">
              <span
                className={
                  "pill " +
                  (s.phase === "Published"
                    ? "teal"
                    : s.phase === "Pending"
                      ? "amber"
                      : "")
                }
              >
                {s.phase}
              </span>
              <label className="version">
                Version
                <select
                  value={at}
                  onChange={(e) => {
                    A(e.target.value);
                    F(null);
                    V(null);
                    Z(null);
                  }}
                >
                  <option value="">Live · v{events.length}</option>
                  {[0, ...events.map((e) => e.version)].map((v) => (
                    <option key={v} value={v}>
                      v{v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          {at !== "" && (
            <div className="callout">
              Historical version {s.version}. Playback controls are locked;
              private previews remain available.
            </div>
          )}
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="status good" role="status">
              {notice}
            </div>
          )}
          {busy && <div className="loading-bar" />}
          {tab === "Studio" && (
            <>
              <div className="summary">
                <div>
                  <span>Current beat</span>
                  <strong>
                    {s.tick}
                    <small> / {score.haze.length}</small>
                  </strong>
                </div>
                <div>
                  <span>Energy</span>
                  <strong>
                    {fmt(s.energy)} <small>units</small>
                  </strong>
                </div>
                <div>
                  <span>Readability loss</span>
                  <strong>{fmt(s.loss)}</strong>
                </div>
                <div>
                  <span>Stall allowance</span>
                  <strong className="small-metric">
                    {s.fault ? "Consumed" : "Available"}
                  </strong>
                </div>
                <div className="summary-progress">
                  <span>Performance timeline</span>
                  <div className="beat-track">
                    {Array.from({ length: score.haze.length + 1 }, (_, i) => (
                      <button
                        key={i}
                        className={
                          (i <= s.tick ? "done " : "") +
                          (i === s.tick ? "current " : "") +
                          (score.cues.some((c) => c.tick === i)
                            ? "cue-beat"
                            : "")
                        }
                        title={
                          "Beat " +
                          i +
                          (score.cues.some((c) => c.tick === i) ? " · cue" : "")
                        }
                        onClick={() => {
                          if (i === 0) A("0");
                          else {
                            const e = events.find(
                              (e) =>
                                e.snapshot.tick === i &&
                                e.command.action === "record",
                            );
                            if (e) A(String(e.version));
                          }
                        }}
                      >
                        {i}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="studio-layout">
                <div className="stage-stack">
                  <section className="panel">
                    <div className="panel-heading">
                      <div>
                        <h2>Stage lattice</h2>
                        <p>Two levels · select a cube to inspect its rays</p>
                      </div>
                      <div className="inline">
                        <label className="toggle">
                          <input
                            type="checkbox"
                            checked={remove}
                            onChange={(e) => M(e.target.checked)}
                          />
                          Removal preview
                        </label>
                      </div>
                    </div>
                    <div className="stage-levels">
                      {[0, 1].map((z) => (
                        <Grid
                          key={z}
                          name={z ? "Upper level · z=1" : "Ground level · z=0"}
                          height={3}
                          offset={9 * z}
                          pixels={s.cells}
                          cells={s.cells}
                          blocked={score.blocked}
                          selected={cube !== null ? s.cells[cube] : undefined}
                          onSelect={(p, k) => {
                            if (k >= 0) selectCube(k);
                          }}
                        />
                      ))}
                    </div>
                    <div className="cube-list">
                      {s.cells.map((v, i) => (
                        <button
                          className={
                            cube === i || rayLabels.includes(letters[i])
                              ? "selected-cube"
                              : ""
                          }
                          key={i}
                          onClick={() => selectCube(i)}
                        >
                          <span className={"cube cube-" + i}>{letters[i]}</span>
                          <div>
                            <strong>Cell {v}</strong>
                            <small>({coords(v).join(", ")})</small>
                          </div>
                        </button>
                      ))}
                    </div>
                    {pixel && (
                      <p className="callout">
                        {screens[pixel[0]]} pixel {pixel[1]} · ray:{" "}
                        {rayLabels.length
                          ? [...new Set(rayLabels)].join(", ")
                          : "No cube"}
                      </p>
                    )}
                  </section>
                  <section className="panel projections">
                    <div className="panel-heading">
                      <div>
                        <h2>Audience projections</h2>
                        <p>
                          {s.next
                            ? "Next cue · beat " + s.next.tick
                            : "No remaining cues"}
                        </p>
                      </div>
                      <span className={"pill " + (s.match ? "teal" : "amber")}>
                        {score.cues.some((c) => c.tick === s.tick)
                          ? s.match
                            ? "Cue matched"
                            : "Cue differs"
                          : "Uncued beat"}
                      </span>
                    </div>
                    <div className="screen-grid">
                      {s.masks.slice(0, 3).map((m, i) => (
                        <Grid
                          key={i}
                          name={screens[i]}
                          pixels={
                            remove && cube !== null ? s.removal[cube][i] : m
                          }
                          height={i === 2 ? 3 : 2}
                          guide={
                            score.cues.find((c) => c.tick === s.tick)?.masks[
                              i
                            ] ||
                            s.next?.masks[i] ||
                            []
                          }
                          ray={s.rays[i]}
                          selected={
                            pixel?.[0] === i
                              ? pixel[1]
                              : cube !== null
                                ? Object.keys(s.rays[i])
                                    .map(Number)
                                    .find((p) =>
                                      s.rays[i][p].includes(letters[cube]),
                                    )
                                : undefined
                          }
                          onSelect={(p) => selectPixel(i, p)}
                        />
                      ))}
                    </div>
                    <div className="legend">
                      <span>
                        <i className="swatch dark" /> Dark pixel
                      </span>
                      <span>
                        <i className="swatch cue" /> Cue pixels
                      </span>
                    </div>
                    <div className="wall-section">
                      <div className="inline spread">
                        <div>
                          <h3>Fourth wall</h3>
                          <p>
                            Current exposure + persistence from previous beat
                          </p>
                        </div>
                        <span className={"pill " + (s.breach ? "red" : "teal")}>
                          {s.breach ? "Seal revealed" : "Seal protected"}
                        </span>
                      </div>
                      <Grid
                        name="Salt wall · visible union"
                        width={5}
                        pixels={wall.visible}
                        guide={score.seal}
                        fresh={wall.fresh}
                        persist={wall.persist}
                        both={wall.both}
                        ray={wall.currentRays}
                        selected={pixel?.[0] === 3 ? pixel[1] : undefined}
                        onSelect={(p) => selectPixel(3, p)}
                      />
                      <div className="legend">
                        <span>
                          <i className="swatch fresh" /> Fresh
                        </span>
                        <span>
                          <i className="swatch persist" /> Persistent
                        </span>
                        <span>
                          <i className="swatch both" /> Both
                        </span>
                        <span>
                          <i className="swatch cue" /> Seal
                        </span>
                      </div>
                      <details>
                        <summary>Ray and exposure evidence</summary>
                        <p>
                          Previous: {wall.previous.join(", ") || "Opening"} ·
                          Current: {wall.current.join(", ")}
                        </p>
                        <p>
                          Previous cubes:{" "}
                          {Object.entries(wall.previousRays)
                            .map(([p, a]) => p + ":" + a.join(""))
                            .join(" / ") || "—"}
                        </p>
                        <p>
                          Current cubes:{" "}
                          {Object.entries(wall.currentRays)
                            .map(([p, a]) => p + ":" + a.join(""))
                            .join(" / ")}
                        </p>
                      </details>
                    </div>
                  </section>
                </div>
                <div className="control-stack">
                  <section className="panel control">
                    <div className="eyebrow">{role.toUpperCase()} DESK</div>
                    <h2>
                      {s.phase === "Pending"
                        ? "Pending instruction"
                        : s.phase === "Published"
                          ? "Published performance"
                          : "Performance control"}
                    </h2>
                    {s.phase === "Dark" && (
                      <>
                        <p>
                          The stage is dark. Certification checks every allowed
                          interruption before opening.
                        </p>
                        {role === "director" && (
                          <button
                            className="primary full"
                            disabled={disabled}
                            onClick={() => command("open")}
                          >
                            Open certified show
                          </button>
                        )}
                      </>
                    )}
                    {s.phase === "Pending" && (
                      <>
                        <div className="target-callout">
                          <span>Queued by director</span>
                          <strong>
                            {s.pending
                              .map((v, i) => letters[i] + ":" + v)
                              .join("  /  ")}
                          </strong>
                        </div>
                        {role === "operator" ? (
                          <div className="outcome-buttons">
                            {[
                              -1,
                              ...(!s.fault
                                ? s.pending.flatMap((p, i) =>
                                    p !== s.cells[i] ? [i] : [],
                                  )
                                : []),
                            ].map((o) => (
                              <button
                                className={o === -1 ? "primary" : "secondary"}
                                key={o}
                                disabled={disabled}
                                onClick={() => command("record", { stall: o })}
                              >
                                {label(o)}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p>
                            Awaiting the operator’s receipt. The target is
                            reserved and cannot be replaced.
                          </p>
                        )}
                      </>
                    )}
                    {s.phase === "Live" && s.tick === score.haze.length && (
                      <>
                        {role === "director" ? (
                          <button
                            className="primary full"
                            disabled={disabled}
                            onClick={() => command("submit")}
                          >
                            Submit for review
                          </button>
                        ) : (
                          <p>
                            Closing pose reached; awaiting director submission.
                          </p>
                        )}
                      </>
                    )}
                    {s.phase === "Review" && (
                      <>
                        {role === "critic" ? (
                          <>
                            <p>
                              Publication verifies the journal and accepted
                              performance.
                            </p>
                            <button
                              className="primary full"
                              disabled={disabled}
                              onClick={() => command("publish")}
                            >
                              Verify & publish
                            </button>
                          </>
                        ) : (
                          <p>Awaiting independent critic review.</p>
                        )}
                      </>
                    )}
                    {s.phase === "Published" && (
                      <div className="status good">
                        Immutable publication ·{" "}
                        {s.preferred
                          ? "Preferred policy followed"
                          : "Valid alternative performance"}
                      </div>
                    )}
                    {s.tick < score.haze.length && s.phase !== "Published" && (
                      <>
                        <div className="section-rule" />
                        <h3>Private rehearsal</h3>
                        <label>
                          Target in label order
                          <input
                            value={target}
                            onChange={(e) => D(e.target.value)}
                            placeholder={s.cells.join(", ")}
                          />
                        </label>
                        <label>
                          Outcome
                          <select
                            value={outcome}
                            onChange={(e) => O(Number(e.target.value))}
                          >
                            <option value={-1}>Full execution</option>
                            {letters.slice(0, s.cells.length).map((l, i) => (
                              <option key={l} value={i}>
                                Stall {l}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="button-group">
                          <button
                            disabled={busy}
                            onClick={() =>
                              run(async () =>
                                V(
                                  await api(path + "/check" + query, {
                                    target: parsed(),
                                    stall: outcome,
                                  }),
                                ),
                              )
                            }
                          >
                            Preview
                          </button>
                          {role === "director" && s.phase === "Live" && (
                            <button
                              className="primary"
                              disabled={disabled}
                              onClick={() =>
                                run(() => commit("queue", { target: parsed() }))
                              }
                            >
                              Queue frame
                            </button>
                          )}
                        </div>
                        {pv && (
                          <div
                            className={
                              "preview " + (pv.ok ? "valid" : "invalid")
                            }
                          >
                            <strong>
                              {pv.ok
                                ? "Legal realised frame"
                                : "Refused preview"}
                            </strong>
                            <p>
                              {pv.reason || "Cells " + pv.realised.join(", ")}
                            </p>
                            {pv.realised && (
                              <>
                                <p>
                                  Proposed: {pv.proposed.join(", ")} · Realised:{" "}
                                  {pv.realised.join(", ")} · Moving:{" "}
                                  {pv.moving
                                    .map((i) => letters[i])
                                    .join(", ") || "none"}
                                </p>
                                <details>
                                  <summary>
                                    Preview projections and wall
                                  </summary>
                                  {pv.masks?.slice(0, 3).map((m, i) => (
                                    <p key={i}>
                                      {screens[i]}: {m.join(", ")}
                                    </p>
                                  ))}
                                  <p>
                                    Fresh: {pv.wall?.fresh.join(", ")} ·
                                    Persistent: {pv.wall?.persist.join(", ")} ·
                                    Both: {pv.wall?.both.join(", ")}
                                  </p>
                                </details>
                              </>
                            )}
                            {pv.cost && (
                              <p>
                                Energy {pv.cost[0]} · loss {pv.cost[1]} ·
                                visibility {(pv.p * 100).toFixed(1)}%
                              </p>
                            )}
                            {pv.wall && (
                              <p>Visible marks: {pv.wall.visible.join(", ")}</p>
                            )}
                            {pv.diff?.map((d, i) =>
                              d.missing.length || d.extra.length ? (
                                <small key={i}>
                                  {screens[i]} missing {d.missing.join(",")} /
                                  extra {d.extra.join(",")}
                                </small>
                              ) : null,
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </section>
                  <section className="panel policy">
                    <div className="panel-heading">
                      <h2>Guaranteed policy</h2>
                      <span className="pill">Exact minimax</span>
                    </div>
                    <button
                      className="primary full"
                      disabled={busy || s.tick === score.haze.length}
                      onClick={() => calc(true)}
                    >
                      Calculate continuation
                    </button>
                    {chosen && (
                      <>
                        <div className="mini-stats">
                          <div>
                            <span>Geometric</span>
                            <strong>{chosen.geometric}</strong>
                          </div>
                          <div>
                            <span>Guaranteed</span>
                            <strong>{chosen.guaranteed}</strong>
                          </div>
                        </div>
                        {chosen.plan ? (
                          <>
                            <div className="target-callout">
                              <span>Recommended next target</span>
                              <strong>
                                {chosen.plan.target.join("  /  ")}
                              </strong>
                              <span>
                                Worst pair: {chosen.plan.value.join(" / ")}
                              </span>
                            </div>
                            <button
                              className="full"
                              onClick={() => D(chosen.plan.target.join(", "))}
                            >
                              Use preferred target
                            </button>
                            <p>
                              Greedy:{" "}
                              {chosen.greedy.target?.join(", ") || "None"} ·{" "}
                              {chosen.states} states · {chosen.elapsedMs} ms
                            </p>
                            <details>
                              <summary>Outcomes and continuation</summary>
                              {chosen.plan.outcomes.map((o) => (
                                <div className="line" key={o.outcome}>
                                  <b>{label(o.outcome)}</b>
                                  <span>
                                    {o.cells.join(", ")} →{" "}
                                    {o.nextTarget?.join(", ")}
                                  </span>
                                </div>
                              ))}
                            </details>
                          </>
                        ) : (
                          <p className="alert">No guaranteed continuation.</p>
                        )}
                        <button
                          onClick={() =>
                            file("policy-certificate.json", chosen.certificate)
                          }
                        >
                          Export proof
                        </button>
                        <button onClick={() => Q("Evidence")}>
                          Inspect branches
                        </button>
                      </>
                    )}
                  </section>
                  <section className="panel">
                    <h2>Placement catalogue</h2>
                    <p>Static cue matches, independent of motion.</p>
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(async () =>
                          Z(await api(path + "/analysis" + query)),
                        )
                      }
                    >
                      Enumerate placements
                    </button>
                    {analysis && (
                      <div className="scroll-list">
                        {analysis.placements.map((p) => (
                          <details key={p.tick}>
                            <summary>
                              Beat {p.tick}: inspect sets and assignments
                            </summary>
                            <p>
                              Occupied sets:{" "}
                              {p.sets.map((a) => a.join("/")).join(" · ") ||
                                "None"}
                            </p>
                            <p>
                              Labelled assignments:{" "}
                              {p.assignments
                                ?.map((a) =>
                                  a
                                    .map((v, i) => letters[i] + ":" + v)
                                    .join(" "),
                                )
                                .join(" · ") || "None"}
                            </p>
                          </details>
                        ))}
                      </div>
                    )}
                    {analysis && (
                      <table>
                        <thead>
                          <tr>
                            <th>Beat</th>
                            <th>Sets</th>
                            <th>Labels</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysis.placements.map((p) => (
                            <tr key={p.tick}>
                              <td>{p.tick}</td>
                              <td>{p.occupiedSets}</td>
                              <td>{p.labelledAssignments}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </section>
                </div>
              </div>
            </>
          )}
          {tab === "Evidence" && (
            <div className="content-stack">
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Journal & publication</h2>
                    <p>
                      Score {s.scoreId} · model {s.modelId} · publication
                      version {s.version}
                    </p>
                  </div>
                  <div className="button-group">
                    <button onClick={() => file(id + "-journal.json", events)}>
                      Export journal
                    </button>
                    <button onClick={() => window.print()}>
                      Print critic report
                    </button>
                  </div>
                </div>
                <div className="metrics three">
                  <div>
                    <span>Version</span>
                    <strong>{s.version}</strong>
                  </div>
                  <div>
                    <span>Total energy</span>
                    <strong>{s.energy}</strong>
                  </div>
                  <div>
                    <span>Total loss</span>
                    <strong>{s.loss}</strong>
                  </div>
                </div>
                <p>
                  Opening pose: {score.home.join(", ")} · Policy:{" "}
                  {s.preferred ? "preferred" : "valid alternative"} · Phase:{" "}
                  {s.phase}
                </p>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Version</th>
                        <th>Desk</th>
                        <th>Decision</th>
                        <th>Beat</th>
                        <th>Labelled pose</th>
                        <th>Receipt</th>
                        <th>Request</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.map((e) => (
                        <tr key={e.version}>
                          <td>
                            <button onClick={() => A(String(e.version))}>
                              v{e.version}
                            </button>
                          </td>
                          <td>{e.actor}</td>
                          <td>{e.command.action}</td>
                          <td>{e.snapshot.tick}</td>
                          <td>{e.snapshot.cells.join(", ")}</td>
                          <td>
                            {e.command.action === "record"
                              ? label(e.command.stall)
                              : e.command.target?.join(", ") || "—"}
                          </td>
                          <td>
                            <code title={e.requestId}>
                              {e.requestId?.slice(0, 8) || "—"}
                            </code>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!events.length && (
                    <p className="empty">No accepted decisions yet.</p>
                  )}
                </div>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Policy certificate and alternatives</h2>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => calc(true)}
                  >
                    Calculate at selected version
                  </button>
                </div>
                {plan?.certificate && (
                  <>
                    <Branch
                      key={plan.certificate.root}
                      cert={plan.certificate}
                    />
                    <button
                      onClick={() =>
                        file("policy-certificate.json", plan.certificate)
                      }
                    >
                      Export certificate
                    </button>
                    {plan.plan && (
                      <>
                        <h3>Worst versus uninterrupted</h3>
                        <table>
                          <thead>
                            <tr>
                              <th>Beat</th>
                              <th>Worst target / outcome</th>
                              <th>Uninterrupted target</th>
                              <th>Adaptive change</th>
                            </tr>
                          </thead>
                          <tbody>
                            {plan.plan.worst.path.map((p, i) => (
                              <tr key={p.tick}>
                                <td>{p.tick}</td>
                                <td>
                                  {p.target.join(",")} · {label(p.outcome)}
                                </td>
                                <td>
                                  {plan.plan.uninterrupted.path[i]?.target.join(
                                    ",",
                                  )}
                                </td>
                                <td>
                                  {same(
                                    p.target,
                                    plan.plan.uninterrupted.path[i]?.target,
                                  )
                                    ? "—"
                                    : "Changed"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <p>
                          Worst pair {plan.plan.value.join(" / ")} ·
                          Uninterrupted {plan.plan.uninterrupted.energy} /{" "}
                          {plan.plan.uninterrupted.loss}
                        </p>
                      </>
                    )}
                  </>
                )}
              </section>
            </div>
          )}
          {tab === "Score workshop" && (
            <Workshop
              key={id}
              score={score}
              api={api}
              run={run}
              busy={busy}
              role={role}
              id={id}
              changeShow={changeShow}
            />
          )}
          {tab === "Lighting lab" && <Lab api={api} run={run} busy={busy} />}
          <footer className="page-footer">
            PARALLAX · {score.title} · Model {s.model.version} · {s.scoreId}
          </footer>
        </div>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <Studio />
  </Provider>,
);
