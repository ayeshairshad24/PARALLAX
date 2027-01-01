#!/usr/bin/env bash
set -euo pipefail
: "${IMAGE:?provide immutable image reference}" "${RELEASE_DIR:?private release directory}"
[[ "$IMAGE" == *@sha256:* ]] || { echo "Immutable digest required"; exit 1; }
mkdir -p "$RELEASE_DIR"
cp "$RELEASE_DIR/.env" .env
project="${COMPOSE_PROJECT_NAME:-parallax}"
previous=$(cat "$RELEASE_DIR/active" 2>/dev/null || true)
export RELEASE_ID="${IMAGE#*@}"
port=$(grep '^EDGE_PORT=' .env | cut -d= -f2 || true)
port="${port:-8080}"
launch() {
  export IMAGE="$1"
  export RELEASE_ID="${IMAGE#*@}"
  docker pull "$IMAGE" || return 1
  docker compose -p "$project" up -d --wait db cache || return 1
  docker compose -p "$project" run --rm migrate || return 1
  docker compose -p "$project" up -d --no-build --wait --wait-timeout 180 || return 1
  docker compose -p "$project" exec -T edge nginx -s reload || return 1
  local health
  health=$(curl -fsS --retry 6 --retry-connrefused "http://127.0.0.1:$port/health") || return 1
  echo "$health" | grep -F "$RELEASE_ID" || return 1
  BASE_URL="http://127.0.0.1:$port" node --env-file=.env scripts/rehearsal.cjs || return 1
}
if launch "$IMAGE"; then
  printf '%s\n' "$IMAGE" > "$RELEASE_DIR/active"
  printf '{"image":"%s","previous":"%s","status":"deployed","time":"%s"}\n' "$IMAGE" "$previous" "$(date -u +%FT%TZ)" > "$RELEASE_DIR/release.json"
else
  failed="$IMAGE"
  if [ -n "$previous" ] && launch "$previous"; then
    printf '{"failedImage":"%s","restored":"%s","status":"rolled-back","time":"%s"}\n' "$failed" "$previous" "$(date -u +%FT%TZ)" > "$RELEASE_DIR/release.json"
  else echo "Automatic rollback unavailable; preserve database and inspect logs"; fi
  exit 1
fi
