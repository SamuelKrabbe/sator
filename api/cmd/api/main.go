package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/server"
)

func runMigrations(cfg *config.Config, logger *slog.Logger) {
	if err := db.RunMigrations(cfg); err != nil {
		logger.Error("failed to run migrations", "error", err)
		os.Exit(1)
	}
	logger.Info("migrations applied successfully")
}

// runMigrateStatus exits 0 when the database is up to date and 1 when
// migrations are pending, so shell callers can branch on it directly.
func runMigrateStatus(cfg *config.Config, logger *slog.Logger) {
	pending, err := db.PendingMigrations(cfg)
	if err != nil {
		logger.Error("failed to check migration status", "error", err)
		os.Exit(2)
	}
	if pending > 0 {
		fmt.Printf("%d pending migration(s)\n", pending)
		os.Exit(1)
	}
	fmt.Println("up to date")
}

// runSyncCORS is a one-off operator command, not part of normal server
// startup: it needs an R2 token with "Admin Read & Write" permission to
// write the bucket's CORS policy, one tier above the "Object Read & Write"
// scope the running server uses day to day. Swap in an elevated
// STORAGE_ACCESS_KEY/STORAGE_SECRET_KEY just for this invocation.
func runSyncCORS(cfg *config.Config, logger *slog.Logger) {
	ctx := context.Background()

	storage, err := image.NewS3CompatibleProvider(ctx, cfg)
	if err != nil {
		logger.Error("failed to initialize object storage provider", "error", err)
		os.Exit(1)
	}

	if err := storage.EnsureCORS(ctx, cfg.AllowedOrigins); err != nil {
		logger.Error("failed to sync object storage CORS policy", "error", err)
		os.Exit(1)
	}
	logger.Info("object storage CORS policy synced successfully", "allowed_origins", cfg.AllowedOrigins)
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
		case "migrate-status":
			runMigrateStatus(cfg, logger)
		case "sync-cors":
			runSyncCORS(cfg, logger)
		default:
			logger.Error("unknown command", "command", os.Args[1])
			fmt.Fprintf(os.Stderr, "Usage: %s [serve|migrate|migrate-status|sync-cors]\n", os.Args[0])
			os.Exit(1)
		}
		return
	}

	logger.Info("no command provided, defaulting to serve")
	runServer(cfg, logger, logLevel)
}
