package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/server"
)

func runMigrations(cfg *config.Config, logger *slog.Logger) {
	if err := db.RunMigrations(cfg); err != nil {
		logger.Error("failed to run migrations", "error", err)
		os.Exit(1)
	}
	logger.Info("migrations applied successfully")
}

func runServer(cfg *config.Config, logger *slog.Logger, logLevel slog.Level) {
	pool, err := db.Connect(cfg)
	if err != nil {
		logger.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}
	logger.Info("database connected successfully")

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	logger.Info("starting server",
		"port", cfg.ServerPort,
		"log_level", logLevel.String(),
	)
	if err := server.InitServer(ctx, cfg, pool, logger); err != nil {
		logger.Error("server exited with error", "error", err)
		os.Exit(1)
	}
}

func main() {
	cfg := config.LoadConfig()

	var logLevel slog.Level
	switch strings.ToLower(cfg.LogLevel) {
	case "debug":
		logLevel = slog.LevelDebug
	case "warn", "warning":
		logLevel = slog.LevelWarn
	case "error":
		logLevel = slog.LevelError
	default:
		logLevel = slog.LevelInfo
	}

	var handler slog.Handler
	if cfg.IsDev {
		handler = slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{
			Level:     logLevel,
			AddSource: true,
		})
	} else {
		handler = slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
			Level:     logLevel,
			AddSource: true,
		})
	}
	logger := slog.New(handler)
	slog.SetDefault(logger)

	if len(os.Args) > 1 {
		switch os.Args[1] {
		case "serve":
			runServer(cfg, logger, logLevel)
		case "migrate":
			runMigrations(cfg, logger)
		default:
			logger.Error("unknown command", "command", os.Args[1])
			fmt.Fprintf(os.Stderr, "Usage: %s [serve|migrate]\n", os.Args[0])
			os.Exit(1)
		}
		return
	}

	logger.Info("no command provided, defaulting to serve")
	runServer(cfg, logger, logLevel)
}
