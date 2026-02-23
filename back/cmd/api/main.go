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
	logger := slog.New(slog.NewTextHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	cfg := config.LoadConfig()

	if err := db.Connect(cfg); err != nil {
		logger.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	logger.Info("database connected successfully")

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	logger.Info("calculadora-spv server started", "port", cfg.ServerPort)

	server.InitServer(ctx, cfg, logger)
}
