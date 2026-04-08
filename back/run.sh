#!/usr/bin/env bash

docker compose up -d 

cmd="$1"

if [[ -z "$cmd" ]]; then
    go run ./cmd/api/main.go
else
    go run ./cmd/api/main.go "$cmd"
fi

