package db

import (
	"context"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/jackc/pgx/v5/pgxpool"
)

func Connect(cfg *config.Config) (*pgxpool.Pool, error) {
	pool, err := pgxpool.New(context.Background(), cfg.GetDsn())
	if err != nil {
		return &pgxpool.Pool{}, fmt.Errorf("failed to create connection pool: %w", err)
	}

	if err := pool.Ping(context.Background()); err != nil {
		return &pgxpool.Pool{}, fmt.Errorf("failed to ping database: %w", err)
	}

	return pool, nil
}
