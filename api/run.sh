#!/usr/bin/env bash

podman start postgres >/dev/null 2>&1 || podman compose up -d

echo "Waiting for postgres..."

until podman exec postgres pg_isready -U postgres > /dev/null 2>&1; do
    sleep 1
done

echo "Postgres is ready"

VERSION="dev"
if [ -f "VERSION" ]; then
    VERSION=$(cat VERSION)
elif [ -f "../VERSION" ]; then
    VERSION=$(cat ../VERSION)
fi

LDFLAGS="-X 'github.com/SamuelKrabbe/calculadora-spv/back/internal/server.appVersion=${VERSION}'"

cmd="$1"

if [[ -z "$cmd" ]]; then
    go run -ldflags="${LDFLAGS}" ./cmd/api/main.go
else
    go run -ldflags="${LDFLAGS}" ./cmd/api/main.go "$cmd"
fi
