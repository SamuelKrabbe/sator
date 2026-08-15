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

// backfillField is one localized text field on cultivar_details: the pre-i18n
// columns were growth_form and usage, both renamed to their _pt suffix by
// migration 00021.
type backfillField struct {
	rowID      uuid.UUID
	name       string // "growth_form" or "usage"
	sourceText string
}

// fieldsNeedingBackfill inspects one already-fetched row and returns the
// fields whose pt source is non-empty and whose en or es translation is
// still null. It is the same idempotence filter as the SQL query
// (ListCultivarDetailsNeedingTranslationBackfill), applied per field rather
// than per row, because a row can match the query on one field while the
// other field is already fully translated.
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

// backfillWriteParams turns one field's translation result into the params
// for BackfillCultivarDetailsTranslations. Only the target field's four
// columns are set; the other field's params stay nil, and the query's
// COALESCE(nil, col) leaves that field's existing columns untouched.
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

// rowOutcome is what the summary counts, one per row fetched by
// ListCultivarDetailsNeedingTranslationBackfill.
type rowOutcome int

const (
	rowProcessed rowOutcome = iota
	rowSkipped
	rowFailed
)

// classifyRowOutcome turns "how many fields did this row need" and "how many
// of those failed" into the row's outcome. A row the query matched but that
// turns out to need no field (defensive: another run already closed the gap
// between the select and this row being processed) counts as skipped rather
// than processed, since nothing was written for it. Any field failure fails
// the whole row even if a sibling field on the same row succeeded and was
// written — that write already happened and is not undone; the row is
// counted failed so the run's summary flags it for attention, and the next
// run's idempotence filter only re-attempts the field that actually failed.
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

// summarizeBackfill tallies a run's row outcomes. Pure and testable without
// touching a database or DeepL.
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

// runBackfillTranslations is a one-off operator command, run as a Railway
// Pre-deploy Command alongside migrate: it translates cultivar_details rows
// that existed before this feature and only ever had *_pt text. It always
// exits 0 once the database connection (and the initial listing query, which
// signals a schema-level problem rather than a translation one) succeed — a
// DeepL outage, a quota exhaustion, or one bad row must never abort a
// deploy, because a non-zero exit from a Pre-deploy Command does exactly
// that. Per-row failures are logged and counted, and the idempotence filter
// (fieldsNeedingBackfill / ListCultivarDetailsNeedingTranslationBackfill)
// leaves failed rows' target columns null, so the next deploy's run retries
// exactly those rows. Do not "fix" this into os.Exit(1) on translation or
// per-row write errors.
//
// This lives in main.go, not a sibling file, because both api/Dockerfile
// and ./run build/run cmd/api as the single file ./cmd/api/main.go (not the
// ./cmd/api package) — a sibling file's functions would compile under
// `go build ./...` but not under that literal single-file target, and would
// silently never reach the deployed binary.
func runBackfillTranslations(cfg *config.Config, logger *slog.Logger, args []string) {
	fs := flag.NewFlagSet("backfill-translations", flag.ExitOnError)
	dryRun := fs.Bool("dry-run", false, "log the planned writes without writing")
	fs.Parse(args)

	// A missing key means DeepL cannot be called at all; warn and exit 0
	// rather than fail the deploy for the same reason as any other
	// translation-layer problem.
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
