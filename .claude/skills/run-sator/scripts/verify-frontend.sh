#!/usr/bin/env bash
# Mirrors app-ci.yml / admin-ci.yml. Usage: verify-frontend.sh <app|admin> [--full]
set -euo pipefail

target="${1:-}"
full="${2:-}"

if [[ "$target" != "app" && "$target" != "admin" ]]; then
  echo "Usage: $0 <app|admin> [--full]" >&2
  exit 1
fi

repo_root="$(cd "$(dirname "$0")/../../../.." && pwd)"
cd "$repo_root/$target"

echo "==> npm test ($target)"
npm test

echo "==> npx tsc -b --noEmit ($target)"
npx tsc -b --noEmit

echo "==> npm run lint ($target)"
npm run lint

if [[ "$full" == "--full" ]]; then
  echo "==> npm run build ($target)"
  npm run build
fi

echo "OK"
