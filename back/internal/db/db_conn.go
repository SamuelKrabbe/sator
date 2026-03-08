package db

import (
	"context"
	"fmt"

	"database/sql"
	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/jackc/pgx/v5/pgxpool"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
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

func RunMigrations(cfg *config.Config) error {
	db, err := sql.Open("pgx", cfg.GooseDBString)
	if err != nil {
		return err
	}
	defer db.Close()

	goose.SetDialect(cfg.GooseDriver)
	return goose.Up(db, cfg.GooseMigrationDir)
}
