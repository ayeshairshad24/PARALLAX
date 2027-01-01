# Engineering record — Parallax
## Work and review
The supplied starter is preserved as the `starter-baseline` Git tag in the portable history bundle. The completed implementation is the release candidate, not a claim of an approved or deployed GitHub release. The student must review every change and make an independently understood change during the practical defence.

| Story | Outcome / acceptance | Dependencies | Ownership and review |
|---|---|---|---|
| PA-1 | Validate score; interpret exact screen sets and persistent wall | supplied data | AI-assisted implementation; student review pending |
| PA-2 | Guarantee every stall possibility; independently verify legal policy, minimax and losing proof | PA-1 | AI-assisted; verified domain/oracle evidence |
| PA-3 | Fit, select and evaluate visibility models without leakage | studio.json | AI-assisted; checked grouped splits and API agreement |
| PA-4 | Director queues, operator records, critic verifies and publishes | PA-1/2/3 | AI-assisted; verified PostgreSQL integration |
| PA-5 | Critic reproduces history, idempotency, lock scope and pending recovery | PA-4 | AI-assisted; PostgreSQL integration and lock evidence |
| PA-6 | Responsive stage, role workflows, private previews and proof workshop | PA-1/4 | AI-assisted; browser checks recorded separately |
| PA-7 | Replicated release, cache, monitoring, measured failure recovery | PA-4/5 | AI-assisted configuration; Docker lab review pending |
| PA-8 | CI checks, release digest, approval, rollback and archive | all stories | Student must create private repo, board, PR, approval and release evidence |

**Definition of done:** acceptance criteria satisfied; independent tests and type/format checks pass; no secrets; student self-review; PR approval where authorized; immutable tested image; healthy authenticated rehearsal; release record and rollback proof. A code implementation is not a substitute for external deployment evidence.

## Architecture decisions (ADRs)
1. **Exact dynamic programming rather than heuristic planning.** Bounded lattice and 4-8 beats make exact memoization viable. Key includes labelled cells, beat and consumed stall, not sorted cells or cumulative costs. At each node minimize lexicographic worst outcome. Necessary Manhattan-to-home and next-cue bounds prune; independent oracle checks answers. Reconsider if four-cube open scores exceed worker time or memory; then optimize representation or use stronger admissible bounds, never silently approximate.
2. **PostgreSQL journal as source of truth, Redis as derived acceleration.** Compared optimistic updates and transaction locks. Per-show transaction advisory lock before row lock serializes initial creation and updates; unique constraints enforce history ordering and actor/key identity. Cache keys include committed version and expire after 60 seconds; latest head checked in PostgreSQL. Reconsider if telemetry shows database head lookup dominates read latency; use an atomic publication strategy only if freshness remains demonstrable.
3. **Independent worker for calculations, simple React grids rather than GPU rendering.** The geometry is discrete and screen projections small; CSS grids expose accessible cells and labels without WebGL overhead. Planner requests execute in a bounded worker pool, preventing ordinary reads from waiting on that CPU work. Reconsider after stress tests if process heap or queue saturation affects live reads.
4. **Group-split model selection.** Training positive fraction, deterministic logistic regression and smoothed lookup evaluated on batches 76-90 after fitting on batches 1-75; selection followed by refitting on 1-90 and untouched evaluation on 91-140. Model inputs are normalized for logit; no session crosses split. Reconsider if calibration by session shows systematic differences or if model drift appears.

## AI assistance and checked decisions
- AI inspected all nine PDF pages and starter source; requirements tracker maps each material obligation.
- AI wrote exact planner and independent verifier, then compared both on supplied and seeded smaller scores. Tampered certificate rejection confirms absent outcomes are checked. The comparison is independently implemented, not simply another call to the planner.
- AI identified starter defects: row wrap, wall persistence, subset-only cue match, label-sorted memo, lost stall bit, incomplete command identity, cache version contamination. Tests capture minimal counterexamples.
- AI trained models and checked deployed predictions using recorded inputs. An initial contrast range of 0-80 incorrectly excluded observations above 80; it was corrected to 0-100 and API agreement rerun.
- AI prepared role UI, many automated checks, Compose, dashboard, alert rules and release pipeline. Real PostgreSQL and browser results are separate from unavailable Docker/Redis/Grafana evidence.
- Final engineering decision: exact algorithms, real assessed PostgreSQL, clear boundaries around local and external verification. No credentials or raw access tokens submitted.

## Student individual work record — complete in the lab
- Student ID: __________
- Private repository URL: __________
- Board item and acceptance criteria reviewed: __________
- Student-authored/modified code and rationale: __________
- Commit, PR URL, reviewer and actual review decision: __________
- Automated check URL and result: __________
- Released commit/tag, container digest and environment approval: __________
- One independently reproduced challenge and explanation: __________

Do not represent the generated implementation as personally reviewed until the student actually performs that review. The examiner can ask for an unfamiliar cue change and test rerun.

## Release record (fill actual results)
| Field | Actual value |
|---|---|
| Board item / approved PR | Pending external action |
| Commit / tag | See local candidate history; GitHub release pending |
| CI run / security scan | Pending GitHub Actions |
| GHCR immutable digest | Pending registry publication |
| Staging health + authenticated rehearsal | Pending |
| Examination approval + same digest | Pending |
| Failed isolated release / previous digest / rollback rehearsal | Pending |
| Backup restored and replay verified | Pending lab Docker; replay command included |
