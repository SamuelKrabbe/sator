package server

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	_ "embed"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/geoip"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Server struct {
	cfg       *config.Config
	pool      *pgxpool.Pool
	queries   sqlc.Querier
	router    *http.ServeMux
	handler   http.Handler
	logger    *slog.Logger
	sseCtx    context.Context
	sseCancel context.CancelFunc

	// geo owns the GeoLite2 reader and its weekly refresh goroutine, both
	// created in MapHandlers and released on shutdown.
	geo *geoip.Updater

	// storage overrides the real S3-compatible provider MapHandlers would
	// otherwise construct from cfg. Nil in production; tests set it before
	// calling MapHandlers to avoid touching real object storage.
	storage image.StorageProvider
}

func NewServer(cfg *config.Config, pool *pgxpool.Pool, logger *slog.Logger) *Server {
	sseCtx, sseCancel := context.WithCancel(context.Background())
	return &Server{
		cfg:       cfg,
		pool:      pool,
		queries:   sqlc.New(pool),
		router:    http.NewServeMux(),
		logger:    logger,
		sseCtx:    sseCtx,
		sseCancel: sseCancel,
	}
}

func InitServer(ctx context.Context, cfg *config.Config, pool *pgxpool.Pool, logger *slog.Logger) error {
	server := NewServer(cfg, pool, logger)
	if err := server.MapHandlers(ctx); err != nil {
		return fmt.Errorf("map handlers: %w", err)
	}
	return server.Run(ctx)
}

func (s *Server) Run(ctx context.Context) error {
	httpServer := &http.Server{
		Addr:         ":" + strconv.Itoa(s.cfg.ServerPort),
		Handler:      s.handler,
		ReadTimeout:  s.cfg.ServerReadTimeout,
		WriteTimeout: s.cfg.ServerWriteTimeout,
		IdleTimeout:  60 * time.Second,
	}

	serverErrors := make(chan error, 1)
	go func() {
		s.logger.Info("server listening", "address", httpServer.Addr)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			serverErrors <- err
		}
	}()

	shutdown := make(chan os.Signal, 1)
	signal.Notify(shutdown, os.Interrupt, syscall.SIGTERM)
	defer signal.Stop(shutdown)

	select {
	case err := <-serverErrors:
		return err
	case <-shutdown:
		s.logger.Warn("received shutdown signal")
		s.sseCancel() // close all SSE connections first
	case <-ctx.Done():
		s.logger.Warn("context canceled")
		s.sseCancel()
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	defer s.pool.Close()
	if s.geo != nil {
		defer s.geo.Close()
	}

	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		s.logger.Error("graceful shutdown failed", "error", err)
		_ = httpServer.Close()
		return err
	}

	s.logger.Info("server stopped gracefully")
	return nil
}

var appVersion = "dev"

func (s *Server) apiVersion() string {
	major, _, _ := strings.Cut(strings.TrimSpace(appVersion), ".")
	return fmt.Sprintf("v%s", major)
}
