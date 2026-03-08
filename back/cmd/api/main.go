package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/server"
)

func main() {
	cfg := config.LoadConfig()

	logLevel := slog.LevelInfo
	if cfg.LogLevel == "debug" {
		logLevel = slog.LevelDebug
	}
	logger := slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: logLevel}))
	slog.SetDefault(logger)

	pool, err := db.Connect(cfg)
	if err != nil {
		logger.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}
	logger.Info("database connected successfully")

	if err := db.RunMigrations(cfg); err != nil {
		logger.Error("failed to run migrations", "error", err)
		os.Exit(1)
	}
	logger.Info("migrations applied successfully")

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	logger.Info("starting server", "port", cfg.ServerPort)
	if err := server.InitServer(ctx, cfg, pool, logger); err != nil {
		logger.Error("server exited with error", "error", err)
		os.Exit(1)
	}
}
