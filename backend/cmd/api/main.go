package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/SamuelKrabbe/calculadora-spv/backend/config"
	"github.com/SamuelKrabbe/calculadora-spv/backend/internal/db"
)

func main() {
	logger := slog.New(slog.NewTextHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	logger.Info("Hello from Calculadora SPV API")

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	logger.Info("Context initialized")

	cfg := config.InitConfig()
	pool := db.InitDB(ctx, cfg)
	defer pool.Close()

	logger.Info("Starting api server")
	// server.InitServer(ctx, cfg, pool, *logger)
}
