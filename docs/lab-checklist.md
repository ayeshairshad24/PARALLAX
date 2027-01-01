# Lab evidence — before submitting
The following checks require the authorized university machine, GitHub or CI. Do not invent evidence.
- Make the private repository, import the portable Git bundle, create a Project board using the stories in engineering.md. Move one story through a real branch, review and PR. Configure staging/examination environments with approval and runner access only if available.
- Set up .env with the supplied generator. Keep it private, never copy it into GCR or Git.
- Start Compose. Verify both API replicas healthy, PostgreSQL, Redis, NGINX, Grafana and Prometheus. Open Grafana, sign in with local .env password, capture dashboard and alert evidence only after generating traffic.
- Run integration and browser checks via the network address. Cold/warm and subsequent read: run cache-check. Stop cache only in isolated lab and run cache-check again; restart it afterwards. Capture counters/latency and confirm reads/commands still work.
- Run healthy load then interrupted load, same WORKLOAD_SEED. Save generated JSON, screenshot dashboard/alerts and complete incident report (request ID, journal version, elapsed redundancy loss, recovery and limits). Outage script stops only east for roughly 25 seconds and restores it; do not run against production.
- Run both public rehearsals on independent Compose projects, then preferred policy. Replay at version 2 (pending) and at final version, export evidence; pick an operator outcome manually using separate browser profiles.
- Execute ops/backup-restore.ps1 to create a separate restore instance and verify replay. Keep only textual verification, not database files.
- Run the real PostgreSQL query-plan/locking script in east. It creates 10,000 synthetic decision rows in a transaction and rolls them back.
- Configure scoped registry and release approvals; run actual required checks, immutable publish and staging/examination promotion. Attempt a failed release only in isolation and verify previous digest and accepted records restored.
- Attach generated evidence, fill individual work record, rename one ZIP to roll number and upload only the approved archive.
