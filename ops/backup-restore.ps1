# From Parallax, regular PowerShell. Separate Compose project/volume; never alters primary.
$ErrorActionPreference="Stop"
$backup=Join-Path $env:TEMP ("parallax-"+[guid]::NewGuid().ToString()+".backup")
docker compose exec -T db pg_dump -U stage -Fc -f /tmp/parallax.backup stage
if($LASTEXITCODE){throw "Backup failed"}
$source=(docker compose ps -q db).Trim()
docker cp "${source}:/tmp/parallax.backup" $backup
if($LASTEXITCODE){throw "Copy backup failed"}
$restore="parallax-restore-"+(Get-Date -Format HHmmss)
docker compose -p $restore up -d --wait db
if($LASTEXITCODE){throw "Restore database failed to start"}
$destination=(docker compose -p $restore ps -q db).Trim()
docker cp $backup "${destination}:/tmp/parallax.backup"
docker compose -p $restore exec -T db pg_restore -U stage -d stage /tmp/parallax.backup
if($LASTEXITCODE){throw "Restore failed"}
docker compose -p $restore run --rm --no-deps east node scripts/replay-db.cjs
if($LASTEXITCODE){throw "Replay mismatch"}
docker compose exec -T db rm /tmp/parallax.backup
docker compose -p $restore exec -T db rm /tmp/parallax.backup
Remove-Item $backup
Write-Host "Independent restore project: $restore. Retain until examiner reviews."
