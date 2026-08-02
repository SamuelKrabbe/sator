#!/usr/bin/env bash
# Backup/restore src/main.tsx for temporary UI-harness swaps.
# Usage: swap-entrypoint.sh <app|admin> <backup|restore>
set -euo pipefail

target="${1:-}"
action="${2:-}"

if [[ "$target" != "app" && "$target" != "admin" ]]; then
  echo "Usage: $0 <app|admin> <backup|restore>" >&2
  exit 1
fi

repo_root="$(cd "$(dirname "$0")/../../../.." && pwd)"
entry="$repo_root/$target/src/main.tsx"
backup="$entry.bak"

case "$action" in
  backup)
    if [[ -f "$backup" ]]; then
      echo "FAIL: stale backup already exists at $backup — restore or remove it first" >&2
      exit 1
    fi
    cp "$entry" "$backup"
    echo "Backed up $entry -> $backup"
    ;;
  restore)
    if [[ ! -f "$backup" ]]; then
      echo "FAIL: no backup found at $backup" >&2
      exit 1
    fi
    cp "$backup" "$entry"
    if ! diff -q "$backup" "$entry" >/dev/null; then
      echo "FAIL: restored file does not match backup" >&2
      exit 1
    fi
    rm "$backup"
    echo "Restored $entry, verified identical to backup, removed $backup"
    ;;
  *)
    echo "Usage: $0 <app|admin> <backup|restore>" >&2
    exit 1
    ;;
esac
