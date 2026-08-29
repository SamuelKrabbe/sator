#!/usr/bin/env bash
# Mirrors .github/workflows/api-ci.yml. Run from anywhere; cd's into api/ itself.
set -euo pipefail

cd "$(dirname "$0")/../../../../api"

echo "==> gofmt -l ."
fmt_out="$(gofmt -l .)"
if [[ -n "$fmt_out" ]]; then
  echo "$fmt_out"
  echo "FAIL: gofmt found unformatted files (gofmt -w . to fix)" >&2
  exit 1
fi

echo "==> go vet ./..."
go vet ./...

echo "==> go test -race ./..."
go test -race ./...

echo "==> go build ./..."
go build ./...

echo "OK"
