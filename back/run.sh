#!/usr/bin/env bash

docker compose up -d 
go run ./cmd/api/main.go
