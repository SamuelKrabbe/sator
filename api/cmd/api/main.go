package main

import (
	"context"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/server"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
	"github.com/google/uuid"
)

func runMigrations(cfg *config.Config, logger *slog.Logger) {
	if err := db.RunMigrations(cfg); err != nil {
		logger.Error("failed to run migrations", "error", err)
		os.Exit(1)
	}
	logger.Info("migrations applied successfully")
}

// Exits 0 when up to date, 1 when migrations are pending, so shell can branch.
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

// Operator command: needs an R2 "Admin Read & Write" token, one tier above the
// server's own scope. README, "Operator commands".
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

// The pre-i18n columns growth_form and usage gained their _pt suffix in 00021.
type backfillField struct {
	rowID      uuid.UUID
	name       string // "growth_form" or "usage"
	sourceText string
}

// Per-field filter: a row can match the query on one field and not the other.
func fieldsNeedingBackfill(row sqlc.CultivarDetail) []backfillField {
	var out []backfillField
	if row.GrowthFormPt != nil && *row.GrowthFormPt != "" && (row.GrowthFormEn == nil || row.GrowthFormEs == nil) {
		out = append(out, backfillField{rowID: row.ID, name: "growth_form", sourceText: *row.GrowthFormPt})
	}
	if row.UsagePt != nil && *row.UsagePt != "" && (row.UsageEn == nil || row.UsageEs == nil) {
		out = append(out, backfillField{rowID: row.ID, name: "usage", sourceText: *row.UsagePt})
	}
	return out
}

// Only the target field's columns are set; nil params hit COALESCE and survive.
func backfillWriteParams(f backfillField, loc translation.Localized) sqlc.BackfillCultivarDetailsTranslationsParams {
	pt, en, es, sourceLang := loc.PT, loc.EN, loc.ES, string(loc.SourceLang)
	params := sqlc.BackfillCultivarDetailsTranslationsParams{ID: f.rowID}
	switch f.name {
	case "usage":
		params.UsagePt = &pt
		params.UsageEn = &en
		params.UsageEs = &es
		params.UsageSourceLang = &sourceLang
	default:
		params.GrowthFormPt = &pt
		params.GrowthFormEn = &en
		params.GrowthFormEs = &es
		params.GrowthFormSourceLang = &sourceLang
	}
	return params
}

type rowOutcome int

const (
	rowProcessed rowOutcome = iota
	rowSkipped
	rowFailed
)

// One failed field fails the row; the sibling's write stands and the next run
// retries only what failed. README, "Translation backfill".
func classifyRowOutcome(fieldsNeeded, fieldsFailed int) rowOutcome {
	if fieldsNeeded == 0 {
		return rowSkipped
	}
	if fieldsFailed > 0 {
		return rowFailed
	}
	return rowProcessed
}

type backfillSummary struct {
	Processed int
	Skipped   int
	Failed    int
}

func summarizeBackfill(outcomes []rowOutcome) backfillSummary {
	var s backfillSummary
	for _, o := range outcomes {
		switch o {
		case rowProcessed:
			s.Processed++
		case rowSkipped:
			s.Skipped++
		case rowFailed:
			s.Failed++
		}
	}
	return s
}

// Never exit non-zero on a translation or row failure, and never move this out of
// main.go. Both rules and their reasons: README, "Translation backfill".
func runBackfillTranslations(cfg *config.Config, logger *slog.Logger, args []string) {
	fs := flag.NewFlagSet("backfill-translations", flag.ExitOnError)
	dryRun := fs.Bool("dry-run", false, "log the planned writes without writing")
	fs.Parse(args)

	// No key is a translation-layer problem like any other: warn, exit 0.
	if cfg.DeepLAPIKey == "" {
		logger.Warn("DEEPL_API_KEY not set, skipping translation backfill")
		return
	}
	logger.Info("DeepL API key present")

	pool, err := db.Connect(cfg)
	if err != nil {
		logger.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	ctx := context.Background()
	q := sqlc.New(pool)

	rows, err := q.ListCultivarDetailsNeedingTranslationBackfill(ctx)
	if err != nil {
		logger.Error("failed to list cultivar details needing translation backfill", "error", err)
		os.Exit(1)
	}

	logger.Info("translation backfill starting", "rows", len(rows), "dry_run", *dryRun)

	tr := translation.NewDeepLClient(cfg.DeepLAPIKey, cfg.DeepLBaseURL, cfg.TranslationTimeout)

	outcomes := make([]rowOutcome, 0, len(rows))
	for _, row := range rows {
		fields := fieldsNeedingBackfill(row)
		failed := 0

		for _, f := range fields {
			loc, err := translation.Localize(ctx, tr, f.sourceText)
			if err != nil {
				logger.Error("failed to translate field, will retry next run", "row_id", f.rowID, "field", f.name, "error", err)
				failed++
				continue
			}

			if *dryRun {
				logger.Info("would backfill field", "row_id", f.rowID, "field", f.name, "source_lang", loc.SourceLang)
				continue
			}

			if err := q.BackfillCultivarDetailsTranslations(ctx, backfillWriteParams(f, loc)); err != nil {
				logger.Error("failed to write backfilled field, will retry next run", "row_id", f.rowID, "field", f.name, "error", err)
				failed++
				continue
			}
		}

		outcomes = append(outcomes, classifyRowOutcome(len(fields), failed))
	}

	summary := summarizeBackfill(outcomes)
	fmt.Printf("translation backfill complete: processed=%d skipped=%d failed=%d\n", summary.Processed, summary.Skipped, summary.Failed)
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
		case "backfill-translations":
			runBackfillTranslations(cfg, logger, os.Args[2:])
		default:
			logger.Error("unknown command", "command", os.Args[1])
			fmt.Fprintf(os.Stderr, "Usage: %s [serve|migrate|migrate-status|sync-cors|backfill-translations]\n", os.Args[0])
			os.Exit(1)
		}
		return
	}

	logger.Info("no command provided, defaulting to serve")
	runServer(cfg, logger, logLevel)
}
