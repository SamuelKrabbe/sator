#!/usr/bin/env bash
# Starts the full stack, waits for health, runs the given command, always tears down.
# Usage: with-stack.sh "<command to run once the API is healthy>"
set -uo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 \"<command to run once stack is healthy>\"" >&2
  exit 1
fi

repo_root="$(cd "$(dirname "$0")/../../../.." && pwd)"
cd "$repo_root"

log="/tmp/sator-run.log"
teardown_done=0
teardown() {
  if [[ "$teardown_done" -eq 0 ]]; then
    teardown_done=1
    ./run down
  fi
}
trap teardown EXIT

./run up -d -q > "$log" 2>&1
if [[ $? -ne 0 ]]; then
  echo "FAIL: ./run up failed, see $log" >&2
  exit 1
fi

ready=0
for i in $(seq 1 60); do
  if curl -sf http://localhost:8080/health >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done

if [[ "$ready" -ne 1 ]]; then
  echo "FAIL: API never became healthy within 60s, see $log" >&2
  exit 1
fi

echo "==> stack healthy, running: $*"
bash -c "$*"
exit $?
