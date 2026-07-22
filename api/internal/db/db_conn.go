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

// PendingMigrations reports how many migrations in cfg.GooseMigrationDir
// have not yet been applied to the database.
func PendingMigrations(cfg *config.Config) (int, error) {
	db, err := sql.Open("pgx", cfg.GooseDBString)
	if err != nil {
		return 0, err
	}
	defer db.Close()

	goose.SetDialect(cfg.GooseDriver)

	current, err := goose.GetDBVersion(db)
	if err != nil {
		return 0, err
	}

	migrations, err := goose.CollectMigrations(cfg.GooseMigrationDir, current, goose.MaxVersion)
	if err != nil {
		if err == goose.ErrNoMigrationFiles {
			return 0, nil
		}
		return 0, err
	}

	return len(migrations), nil
}
