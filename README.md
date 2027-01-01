# PARALLAX — The Fourth Shadow
Air University CS-301L · Exam release candidate. Original starter retained as an identifiable Git baseline; final code adds the exact stall-aware planner, independent proofs, trained model, role desks, PostgreSQL journal, responsive console and deployment tools.

## 1. Windows lab launch (regular VS Code PowerShell)
From the directory containing package.json:
```powershell
node -v
npm.cmd -v
git --version
docker version
docker compose version
npm.cmd ci
node scripts/setup.cjs
docker build -t parallax:local .
docker compose up --no-build -d --wait
docker compose ps
```
Use Node 22.12+ or Node 24. Setup creates one private .env file; run once. Open **http://127.0.0.1:8080**. Retrieve role passwords locally from .env (do not send them anywhere). Use three independent browser profiles with the same show identifier. Director opens, calculates and queues; operator confirms and records; director submits at curtain; critic publishes. Nothing changes on a private preview. Use a new show name for every rehearsal.

PostgreSQL is authoritative. Docker runs migrations in the dedicated migrate service; APIs also initialize under a DB advisory lock. Redis is derived cache. NGINX exposes only loopback 8080, Grafana 3100 and Prometheus 9090. PostgreSQL and Redis have no published ports. Use `docker compose down` without `-v` to preserve data.

## 2. Required checks
```powershell
npm.cmd run build
npm.cmd test
$env:BASE_URL="http://127.0.0.1:8080"
node --env-file=.env --test tests/api.integration.cjs
npx.cmd playwright install chromium
node --env-file=.env node_modules/@playwright/test/cli.js test
node --env-file=.env scripts/cache-check.cjs
docker compose exec -T east node scripts/db-evidence.cjs
```
No administrator installation is needed if Docker is authorized and Node is present. Browser installation may be blocked by university policy; use permitted existing Chrome/Chromium through CHROMIUM_PATH or obtain lab assistance. Actual fresh Compose/Redis and CI verification is not claimed in the supplied evidence.

## 3. Public scores and exact preferred rehearsal
```powershell
node --env-file=.env scripts/field.cjs data/premiere.json premiere
node scripts/replay.cjs exports/premiere.json 2
node scripts/replay.cjs exports/premiere.json
node --env-file=.env scripts/preferred.cjs preferred-twins 5
node scripts/verify.cjs data/orbit.json data/model.json evidence/twins-certificate.json --optimal
```
The last numeric argument to preferred is the requested stall beat; it records a stall only if a cube moves. For The Ferryman keep a separate project and volume:
```powershell
$env:SCORE="tide"; $env:EDGE_PORT="8081"; $env:PROM_PORT="9091"; $env:GRAFANA_PORT="3101"
docker compose -p ferryman up --no-build -d --wait
$env:BASE_URL="http://127.0.0.1:8081"
node --env-file=.env scripts/field.cjs data/encore.json encore
node --env-file=.env scripts/preferred.cjs preferred-ferryman 1
node scripts/replay.cjs exports/encore.json
node scripts/verify.cjs data/tide.json data/model.json evidence/ferryman-certificate.json --optimal
docker compose -p ferryman down
Remove-Item Env:SCORE,Env:EDGE_PORT,Env:PROM_PORT,Env:GRAFANA_PORT
$env:BASE_URL="http://127.0.0.1:8080"
```
For pending-frame restart evidence, run `node --env-file=.env scripts/restart-proof.cjs prepare pending-proof`, then `docker compose restart east`, then `node --env-file=.env scripts/restart-proof.cjs resume pending-proof`. The operator alone records the outcome; the original queue key returns the saved Pending response.

The comparison, static placement counts, full/fixed outcome traces, revised challenge scores and independent verifier reports are in evidence. `npm.cmd run challenges` recomputes all. `node scripts/comparisons.cjs` checks a greedy alternative against the adaptive policy. `npm.cmd run train` (after build) reproduces the model, grouped split and evaluation. Rebuild image after training for deployed model agreement. Replace model.json with a valid fixed model version/w to compare; keep original file and identities.

## 4. Monitoring, cache, outage and restore
```powershell
node --env-file=.env scripts/cache-check.cjs
$env:RUN_ID="healthy"
node --env-file=.env scripts/load.cjs
$env:RUN_ID="interrupted"; $env:OUTAGE="1"
node --env-file=.env scripts/load.cjs
Remove-Item Env:OUTAGE,Env:RUN_ID
powershell -NoProfile -File ops/backup-restore.ps1
```
Health checks and telemetry: Grafana http://127.0.0.1:3100 (admin + private GRAFANA_PASSWORD); Prometheus http://127.0.0.1:9090/alerts. Workload: 100 warmup reads, 1,000 operations, 20 clients, 200 decision attempts, same deterministic seed. Outage mode stops east for 25 seconds then restores it and probes 100 recovery reads. Do this only inside isolated examination stack. Use ops/cache-check and compare Prometheus counters before/after. To test Redis fallback, stop cache, run cache-check, start cache; latest reads still check PostgreSQL. Redis keys `parallax:v2:{show}:{version}` expire after 60 seconds; immutable versions avoid stale/cross-version reads. Version zero is not cached. Cold and warm reads both query the authoritative head; old keys never overwrite the current one.

Alert redundancy: sum(up) < 2 for 15s; first inspect replicas, NGINX, logs and health, restore and verify both targets. Experience alert: p95 GET > 0.5 seconds or HTTP 5xx fraction >1% over two-minute window for 30s; correlate request ID and journal version, investigate DB/cache/CPU then verify threshold recovery. Complete docs/incident-template.md with measured evidence.

Backup script creates a separate Compose project/database volume, exports a temporary backup, restores and replays through independent database connection; remove temporary dump, retain textual result. If execution policy blocks script, run its commands individually in normal PowerShell instead of changing system policy.

## 5. API and persistence
POST /login (name/password), authenticated GET /api/score, GET /api/show/:id[?at=n], GET /plan[?at=n&certificate=1], GET /analysis[?at=n], POST /check[?at=n], GET /events, POST /api/show/:id (key, version, action and action-only fields). New POST /api/show/:id/draft takes {score}; POST /api/score/validate and /concession take {score}; GET /api/lighting and /caretaker; POST /api/predict; POST /api/logout. Both Postman files are ready to import; fill locally generated passwords in the environment. Status 400 invalid, 401 unauthenticated, 403 denied role, 409 conflicting accepted state. Command identity is canonical validated content scoped to actor/show/key; exact replay returns stored response. New version and journal insert atomic. Advisory transaction lock over show id is acquired before row lock, including no-row case. Unrelated ids are independent; hash collisions may conservatively serialize. Unique version/key indexes make history/duplicate retrieval efficient and add write cost; actual EXPLAIN in evidence. Historical trigger rejects application updates/deletes. Migration UpgradeJournal1700000000000 upgrades the original schema and preserves existing rows; old starter history is explicitly identified as legacy and may not pass the corrected algorithm.

## 6. Git and release
Import the local Git history bundle or initialize a private repository while preserving the starter baseline tag. Use `git clone docs/parallax-history.bundle ../Parallax-Git` from the extracted Parallax directory, then add your private GitHub remote in that clone. See docs/engineering.md for board items, acceptance criteria, review/ADR/AI record. GitHub Actions installs lockfile dependencies, checks formatting/types, builds, tests with real Compose PostgreSQL/Redis, checks dependencies/scan, and uploads evidence. The same tested image tar is published to GHCR by commit and digest. Configure required approval environments `staging` and `examination` on isolated trusted runner labelled parallax, separate RELEASE_DIR containing private .env with non-conflicting ports, registry pull access, ENABLE_RELEASE=yes only when ready. Review and promote the same digest. ops/release.sh performs migration, health check, authenticated rehearsal and rollback to previous digest on failure; complete the external release record, do not claim a successful release without actual evidence.

## 7. Submission
See docs/requirements.tsv and docs/master.tsv, exam-report.pdf, docs/lab-checklist.md, evidence and manifest. Source, lockfile, data, scripts, tests, configuration, Postman, report and proof evidence are included. No .env, dependencies, generated builds or database backups. Rename the archive to your roll number and submit after actual lab verification. Complete your individual review/change and release record. A local development SQL.js mode remains only for the original non-assessed fallback; assessed deployment must use real PostgreSQL.
