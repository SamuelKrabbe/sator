package server

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/handlers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/services"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Server struct {
	ctx     context.Context
	cfg     *config.Config
	pool    *pgxpool.Pool
	queries sqlc.Querier
	router  *http.ServeMux
	logger  *slog.Logger
}

func NewServer(ctx context.Context, cfg *config.Config, logger *slog.Logger) *Server {
	router := http.NewServeMux()
	queries := sqlc.New(db.Pool)

	return &Server{
		ctx:     ctx,
		cfg:     cfg,
		pool:    db.Pool,
		queries: queries,
		router:  router,
		logger:  logger,
	}
}

func InitServer(ctx context.Context, cfg *config.Config, logger *slog.Logger) {
	server := NewServer(ctx, cfg, logger)
	if err := server.MapHandlers(); err != nil {
		logger.Error("failed to map handlers", "error", err)
		os.Exit(1)
	}
	if err := server.Run(ctx); err != nil {
		logger.Error("server failed", "error", err)
		os.Exit(1)
	}
}

func (s *Server) Run(ctx context.Context) error {
	httpServer := &http.Server{
		Addr:         ":" + strconv.Itoa(s.cfg.ServerPort),
		Handler:      s.router,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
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

	select {
	case err := <-serverErrors:
		return err
	case <-shutdown:
		s.logger.Warn("received shutdown signal")
	case <-ctx.Done():
		s.logger.Warn("context canceled")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		s.logger.Error("graceful shutdown failed", "error", err)
		_ = httpServer.Close()
		return err
	}

	s.logger.Info("server stopped gracefully")
	return nil
}

func (s *Server) MapHandlers() error {
	cultivarService := services.NewCultivarService(s.queries)
	cultivarHandler := handlers.NewCultivarHandler(cultivarService)

	s.router.HandleFunc("GET /api/v1/health", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"healthy"}`))
	})
	s.router.HandleFunc("POST /api/v1/cultivars", cultivarHandler.CreateCultivar)

	return nil
}
