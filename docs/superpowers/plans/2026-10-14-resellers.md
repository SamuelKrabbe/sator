# Resellers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let several stores sell one brand, each with its own four-digit code and its own logo, by splitting the product out of `partner_brands` into a new `brands` table.

**Architecture:** `brands` holds the product (owner, name, logo, plate, BRS licence, standards). `partner_brands` narrows to *a partner selling a brand* (seller, brand, code, revocation stamp) and stays the brand session's subject, so tokens, login analytics and legal acceptances survive untouched. The API gains `internal/brand` for products; `internal/partner_brands` becomes code CRUD. `admin/` splits into Marcas and Códigos. `app/` keeps its session contract, stops listing other partners, and fixes the report and footer logos.

**Tech Stack:** Go (pgx/v5, sqlc, goose), Postgres; React 19 + TypeScript + Chakra UI 3.36.1 + Vite + vitest; jsPDF.

**Spec:** `docs/superpowers/specs/2026-10-14-resellers-design.md` — read it first; this plan argues from it.

**Execution (chosen 2026-10-14):** Native, via `superpowers:executing-plans`, in one session on Sonnet 5.5 at medium effort: the plan carries the design and the code, so the work is following it, not deciding it. Two independent reviews on Opus 5.5, each a fresh agent given the spec, the plan and the diff: one after Task 6, before admin/ and app/ build on the API contract, and one over the whole branch after Task 16. Fix what each review finds before moving on. **Before Task 1, check the model this session runs on (the system prompt names it); if it is not Sonnet 5.5, stop and tell the user to switch with `/model` first.** The reviews need no switch: they are subagents launched with `model: "opus"`.

## Global Constraints

- Branch: `development` (already fast-forwarded to `main` at `29b77e0`). Never push, merge or `--force`.
- Commits only when the user has asked for them in this session; then `git add` exact paths only. A staged file you did not stage means stop and report. Each task's last step says what to commit *if* commits are on.
- `api/internal/db/sqlc/` is generated: run `sqlc generate` from `api/` after editing `internal/db/migrations/` or `internal/db/queries/`; never hand-edit it.
- Comments: one line, two max, *why* not *how*. No `TODO`.
- Product text Portuguese; code and docs English. Every new `admin/` i18n key goes into all three of `src/i18n/translations/{pt,en,es}.ts`.
- Frontends branch on the error `code`, never on message text.
- UI: roles from `theme/semantic.ts`, `textStyle` names, role radii, spacing `1·2·3·4·6·8·12`; icons only from `react-icons/md`.
- Typecheck with `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json` (bare `npx tsc --noEmit` checks nothing).
- No test reaches the network: both test setups stub `fetch` to a 503; a test needing a response stubs its own.
- Run every new test red first and read *why* it failed before implementing.
- Version: `./bump-version.sh minor` (5.3.0 → 5.4.0) from the repo root; never hand-edit subdirectory `VERSION` copies.
- jsdom green is not evidence for paint, stacking or layout: Task 14 checks the footers and a real PDF in Chromium.

### Running API integration tests

They are `//go:build integration`, are **not** run by CI, and `testutil.Setup` **skips** (it does not fail) when Postgres is unreachable, so a silent skip looks like a pass. Always run them like this, in **one** Bash call (background processes do not survive between calls on this machine), and require zero `SKIP` lines:

```bash
cd /home/samuel/code/sator
RT=$(command -v podman || command -v docker)
$RT compose -f api/docker-compose.yaml up -d postgres
until $RT exec postgres pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
DB="$(grep -E '^POSTGRES_DB=' api/.env | cut -d= -f2 | tr -d '"')_test"; DB="${DB:-app_db_test}"
$RT exec postgres psql -U postgres -tc "SELECT 1 FROM pg_database WHERE datname='$DB'" | grep -q 1 \
  || $RT exec postgres psql -U postgres -c "CREATE DATABASE $DB"
# api/.env points at the hosted database (POSTGRES_SSL=true); the local container speaks no TLS.
(set -o pipefail; cd api && POSTGRES_SSL=false go test -tags integration -p 1 -count=1 -v ./... 2>&1 | grep -E '^(--- (FAIL|SKIP)|FAIL|ok )'); status=$?
$RT compose -f api/docker-compose.yaml stop postgres
exit $status
```

`-p 1` matters: every integration package truncates the same test database.

### Fast checks

- API: `.claude/skills/run-sator/scripts/verify-api.sh` (gofmt, vet, `go test -race`, build — what CI runs).
- `app/` or `admin/`: `.claude/skills/run-sator/scripts/verify-frontend.sh app` (or `admin`); add `--full` before calling a task done.

## Review Focus

1. **An unlicensed reseller code computing a BRS cultivar** (a store's own label, or a code for a brand without the licence) must resolve to the default BRS brand's logo with the *seller's* partner logo, and must refuse when no default exists. Pinned in Task 3 (`TestReseller_UnlicensedCodeFallsBackToDefaultBrs`).
2. **Deleting the owner of a resold brand** (Basso, while Vetmais sells Ponto Alto) must be refused with nothing deleted: Vetmais's code, Ponto Alto and its standards all survive. Pinned in Task 5 (`TestDeletePartner_RefusedWhileItsBrandIsResold`).
3. **Moving a live code to another brand** (Sempre's `1010` to Nova Safra) must keep its sessions and signal `session_refresh`, so an open app swaps standards without a re-login. Pinned in Task 4 (`TestUpdatePartnerBrand_MovingBrandKeepsSessionsAndRefreshes`) and Task 14 (Chromium).
4. **An installed app built before this change**, still calling `GET /partners`, must keep working: login, `/auth/brand/me`, `/standards`, `/brs-brand` unchanged in shape, and the 403 on the list swallowed. Pinned in Task 6 (`TestSecurity_BrandSessionCannotListPartners`) and Task 3 (`TestReseller_SessionShapeIsBackwardCompatible`).
5. **Two logos failing to load on one report** must stamp one Basso, not two; a failed licensed logo on a BRS report must refuse the report. Pinned in Task 13 (`loadLogos` tests).

---

## Phase 1 — API

### Task 1: Error codes on the wire

Frontends must branch on `code`, but only two errors carry one today; `admin/` matches `"brand code already in use"` by message. This task makes every domain error that has a stable code send it, and adds the Postgres helpers later tasks need.

**Files:**
- Modify: `api/internal/my_errors/errors.go`
- Modify: `api/internal/my_errors/errors_test.go`
- Modify: `api/internal/helpers/json.go:33-35`
- Modify: `api/internal/helpers/pg.go`
- Create: `api/internal/helpers/pg_test.go`

**Interfaces:**
- Produces: `myerrors.ErrBrandResold`, `myerrors.ErrPartnerBrandExists`, `myerrors.ErrPartnerBrandNotFound`, `myerrors.Code(err error) string`, `helpers.IsForeignKeyViolation(err error) bool`, `helpers.ConstraintName(err error) string`.

- [ ] **Step 1: Write the failing tests**

Append to `api/internal/my_errors/errors_test.go`:

```go
func TestCode_StableIdentifiers(t *testing.T) {
	cases := []struct {
		err  error
		want string
	}{
		{ErrBrandResold, "brand_resold"},
		{ErrPartnerBrandExists, "partner_brand_exists"},
		{ErrBrandCodeUnavailable, "brand_code_unavailable"},
		{fmt.Errorf("wrapped: %w", ErrBrandResold), "brand_resold"},
		{ErrBrandNotFound, ""},
		{errors.New("anything else"), ""},
	}
	for _, c := range cases {
		if got := Code(c.err); got != c.want {
			t.Errorf("Code(%v) = %q, want %q", c.err, got, c.want)
		}
	}
}

func TestHTTPStatus_ResellerErrors(t *testing.T) {
	if got := HTTPStatus(ErrBrandResold); got != http.StatusConflict {
		t.Errorf("ErrBrandResold: got %d, want 409", got)
	}
	if got := HTTPStatus(ErrPartnerBrandExists); got != http.StatusConflict {
		t.Errorf("ErrPartnerBrandExists: got %d, want 409", got)
	}
	if got := HTTPStatus(ErrPartnerBrandNotFound); got != http.StatusNotFound {
		t.Errorf("ErrPartnerBrandNotFound: got %d, want 404", got)
	}
}
```

Add `"fmt"` to that file's imports if it is not there.

Create `api/internal/helpers/pg_test.go`:

```go
package helpers

import (
	"errors"
	"fmt"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestIsForeignKeyViolation(t *testing.T) {
	fk := &pgconn.PgError{Code: "23503", ConstraintName: "partner_brands_brand_id_fkey"}
	if !IsForeignKeyViolation(fmt.Errorf("deleting: %w", fk)) {
		t.Fatal("a wrapped 23503 was not recognised")
	}
	if IsForeignKeyViolation(&pgconn.PgError{Code: "23505"}) {
		t.Fatal("a unique violation was taken for a foreign-key one")
	}
}

func TestConstraintName(t *testing.T) {
	err := fmt.Errorf("insert: %w", &pgconn.PgError{Code: "23505", ConstraintName: "partner_brands_code_key"})
	if got := ConstraintName(err); got != "partner_brands_code_key" {
		t.Fatalf("got %q", got)
	}
	if got := ConstraintName(errors.New("plain")); got != "" {
		t.Fatalf("a non-Postgres error named a constraint: %q", got)
	}
}
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd api && go test ./internal/my_errors/ ./internal/helpers/`
Expected: build failure — `undefined: ErrBrandResold`, `undefined: Code`, `undefined: IsForeignKeyViolation`, `undefined: ConstraintName`.

- [ ] **Step 3: Implement**

In `api/internal/my_errors/errors.go`, change the brand block's `ErrBrandNotFound` message and add three errors next to it:

```go
	ErrBrandNotFound              = errors.New("brand not found")
	ErrPartnerBrandNotFound       = errors.New("code not found")
	ErrPartnerBrandExists         = errors.New("this partner already has a code for this brand")
	ErrBrandResold                = errors.New("another partner still sells this brand")
```

Add `ErrPartnerBrandNotFound` to the 404 case, and `ErrPartnerBrandExists` and `ErrBrandResold` to the 409 case of `HTTPStatus`. Then add below `HTTPStatus`:

```go
// The identifier a client branches on; the message is prose and may be reworded.
func Code(err error) string {
	switch {
	case errors.Is(err, ErrBrandResold):
		return "brand_resold"
	case errors.Is(err, ErrPartnerBrandExists):
		return "partner_brand_exists"
	case errors.Is(err, ErrBrandCodeUnavailable):
		return "brand_code_unavailable"
	default:
		return ""
	}
}
```

In `api/internal/helpers/json.go`, make `WriteError` carry the code (add the `myerrors` import; `my_errors` imports nothing from `helpers`, so there is no cycle):

```go
func WriteError(w http.ResponseWriter, status int, err error) {
	WriteErrorCode(w, status, err, myerrors.Code(err))
}
```

In `api/internal/helpers/pg.go` add:

```go
func IsForeignKeyViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503"
}

// Which constraint failed, so one write can tell a taken code from a duplicate pair.
func ConstraintName(err error) string {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.ConstraintName
	}
	return ""
}
```

- [ ] **Step 4: Run them to verify they pass**

Run: `cd api && go test ./internal/my_errors/ ./internal/helpers/` — Expected: `ok` for both. Then `.claude/skills/run-sator/scripts/verify-api.sh` — Expected: `OK`.

- [ ] **Step 5: Commit (if commits are on)**

```bash
git add api/internal/my_errors/errors.go api/internal/my_errors/errors_test.go api/internal/helpers/json.go api/internal/helpers/pg.go api/internal/helpers/pg_test.go
git commit -m "feat(api): send a stable code with reseller errors"
```

---

### Task 2: The migration

**Files:**
- Create: `api/internal/db/migrations/00027_split_brands_from_partner_brands.sql`
- Modify: `api/internal/testutil/db.go` (export the migrations dir, add `SetupScratchAt`, truncate `brands`)
- Create: `api/internal/testutil/migration_00027_integration_test.go`

**Interfaces:**
- Produces: tables `brands` and narrowed `partner_brands` exactly as the spec's Model section; constraint names `partner_brands_code_key`, `partner_brands_partner_id_fkey`, `partner_brands_brand_id_fkey`, `partner_brands_partner_brand_unique`, `brand_standards_brand_id_fkey`, `brands_default_brs_must_sell_brs`; `testutil.MigrationsDir() string`; `testutil.SetupScratchAt(t, version int64) *sql.DB`.

Do **not** run `sqlc generate` in this task: Task 3 rewrites the queries that would no longer parse. Between Task 2 and Task 3 the integration suite outside this test is expected to fail at runtime.

- [ ] **Step 1: Add the scratch-database harness**

In `api/internal/testutil/db.go`, rename `migrationsDir` to an exported `MigrationsDir` (update its one caller in `Setup`), add `"brands"` to `tablesToTruncate`, and add:

```go
// A throwaway database migrated to one version, for tests of a migration's data
// transform: Setup always migrates the shared test database to the latest.
func SetupScratchAt(t *testing.T, version int64) *sql.DB {
	t.Helper()
	base := testDSN()
	admin, err := sql.Open("pgx", base)
	if err != nil {
		t.Skipf("integration test database unavailable: %v", err)
	}
	t.Cleanup(func() { admin.Close() })
	if err := admin.Ping(); err != nil {
		t.Skipf("integration test database unavailable: %v", err)
	}

	name := fmt.Sprintf("scratch_%d", time.Now().UnixNano())
	if _, err := admin.Exec("CREATE DATABASE " + name); err != nil {
		t.Fatalf("creating scratch database: %v", err)
	}

	u, err := url.Parse(base)
	if err != nil {
		t.Fatalf("parsing test DSN: %v", err)
	}
	u.Path = "/" + name
	db, err := sql.Open("pgx", u.String())
	if err != nil {
		t.Fatalf("opening scratch database: %v", err)
	}
	t.Cleanup(func() {
		db.Close()
		_, _ = admin.Exec("DROP DATABASE IF EXISTS " + name + " WITH (FORCE)")
	})

	goose.SetDialect("postgres")
	if err := goose.UpTo(db, MigrationsDir(), version); err != nil {
		t.Fatalf("migrating scratch database to %d: %v", version, err)
	}
	return db
}
```

Add `"time"` to the imports.

- [ ] **Step 2: Write the failing migration test**

Create `api/internal/testutil/migration_00027_integration_test.go`:

```go
//go:build integration

package testutil

import (
	"database/sql"
	"testing"

	"github.com/pressly/goose/v3"
)

// Production's shape at 00026: Basso owns Ponto Alto and Nova Safra; Sempre holds
// two copies of them under its own name; Alvorada has its own label.
func seedProductionShape(t *testing.T, db *sql.DB) {
	t.Helper()
	stmts := []string{
		`INSERT INTO images (id, storage_key, mime_type, width, height, hash) VALUES
		 ('00000000-0000-0000-0000-0000000000a1', 'a.png', 'image/png', 1, 1, 'ha'),
		 ('00000000-0000-0000-0000-0000000000a2', 'b.png', 'image/png', 1, 1, 'hb')`,
		`INSERT INTO users (id, email, password_hash) VALUES
		 ('00000000-0000-0000-0000-0000000000f1', 'staff@test.local', 'x')`,
		`INSERT INTO partners (id, name, slug, logo_image_id) VALUES
		 ('00000000-0000-0000-0000-0000000000b1', 'Basso', 'basso', '00000000-0000-0000-0000-0000000000a1'),
		 ('00000000-0000-0000-0000-0000000000b2', 'Sempre', 'sempre', '00000000-0000-0000-0000-0000000000a1'),
		 ('00000000-0000-0000-0000-0000000000b3', 'Alvorada', 'alvorada', '00000000-0000-0000-0000-0000000000a1')`,
		`INSERT INTO partner_brands (id, partner_id, name, code, logo_image_id, can_sell_brs, is_default_brs_brand, logo_plate) VALUES
		 ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'Ponto Alto', '1111', '00000000-0000-0000-0000-0000000000a2', true, true, 'light'),
		 ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1', 'Nova Safra', '2222', '00000000-0000-0000-0000-0000000000a2', true, false, 'dark'),
		 ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b2', 'Sempre Ag Tech', '1010', '00000000-0000-0000-0000-0000000000a2', false, false, 'light'),
		 ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000b3', 'Albor', '3333', '00000000-0000-0000-0000-0000000000a2', false, false, 'light')`,
		`INSERT INTO pms_sets (id, created_by, updated_by) VALUES
		 ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1')`,
		`INSERT INTO brand_standards (id, partner_brand_id, pms_set_id, name, created_by, updated_by) VALUES
		 ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000d1', 'Incrustada', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1'),
		 ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000d1', 'Incrustada', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1')`,
		`INSERT INTO refresh_tokens (subject_id, subject_type, token_hash, expires_at) VALUES
		 ('00000000-0000-0000-0000-0000000000c3', 'partner_brand', 'live-sempre', now() + interval '1 day')`,
	}
	for _, s := range stmts {
		if _, err := db.Exec(s); err != nil {
			t.Fatalf("seeding: %v\n%s", err, s)
		}
	}
}

func scalar[T any](t *testing.T, db *sql.DB, query string, args ...any) T {
	t.Helper()
	var v T
	if err := db.QueryRow(query, args...).Scan(&v); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return v
}

func TestMigration00027_SplitsProductsAndKeepsEveryId(t *testing.T) {
	db := SetupScratchAt(t, 26)
	seedProductionShape(t, db)

	if err := goose.UpTo(db, MigrationsDir(), 27); err != nil {
		t.Fatalf("migrating up: %v", err)
	}

	if n := scalar[int](t, db, `SELECT COUNT(*) FROM brands`); n != 4 {
		t.Fatalf("brands: got %d, want 4", n)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM partner_brands WHERE brand_id <> id`); n != 0 {
		t.Fatalf("%d codes point at a brand other than their own id", n)
	}
	if plate := scalar[string](t, db, `SELECT logo_plate FROM brands WHERE id = '00000000-0000-0000-0000-0000000000c2'`); plate != "dark" {
		t.Fatalf("Nova Safra's plate did not carry over: %q", plate)
	}
	if def := scalar[string](t, db, `SELECT name FROM brands WHERE is_default_brs_brand`); def != "Ponto Alto" {
		t.Fatalf("default BRS brand: got %q", def)
	}
	// Standards resolve through brands now, with unchanged values.
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM brand_standards bs JOIN brands b ON b.id = bs.brand_id`); n != 2 {
		t.Fatalf("standards joined to brands: got %d, want 2", n)
	}
	// The live session's subject still names an existing code.
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM refresh_tokens rt JOIN partner_brands pb ON pb.id = rt.subject_id`); n != 1 {
		t.Fatalf("live refresh tokens resolving to a code: got %d, want 1", n)
	}
	for _, c := range []string{
		"partner_brands_code_key", "partner_brands_partner_id_fkey", "partner_brands_brand_id_fkey",
		"partner_brands_partner_brand_unique", "brand_standards_brand_id_fkey", "brands_default_brs_must_sell_brs",
	} {
		if n := scalar[int](t, db, `SELECT COUNT(*) FROM pg_constraint WHERE conname = $1`, c); n != 1 {
			t.Errorf("constraint %s: found %d", c, n)
		}
	}
	for _, col := range []string{"name", "logo_image_id", "logo_plate", "can_sell_brs", "is_default_brs_brand"} {
		n := scalar[int](t, db, `SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'partner_brands' AND column_name = $1`, col)
		if n != 0 {
			t.Errorf("partner_brands still has %s", col)
		}
	}
}

func TestMigration00027_DownRestoresOneToOneRows(t *testing.T) {
	db := SetupScratchAt(t, 26)
	seedProductionShape(t, db)
	if err := goose.UpTo(db, MigrationsDir(), 27); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	if err := goose.DownTo(db, MigrationsDir(), 26); err != nil {
		t.Fatalf("migrating down: %v", err)
	}
	if name := scalar[string](t, db, `SELECT name FROM partner_brands WHERE code = '2222'`); name != "Nova Safra" {
		t.Fatalf("Nova Safra's name after down: %q", name)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM brand_standards WHERE partner_brand_id = '00000000-0000-0000-0000-0000000000c3'`); n != 1 {
		t.Fatalf("Sempre's standard after down: got %d, want 1", n)
	}
}

func TestMigration00027_DownRefusesOnceACodeIsMoved(t *testing.T) {
	db := SetupScratchAt(t, 26)
	seedProductionShape(t, db)
	if err := goose.UpTo(db, MigrationsDir(), 27); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	// The admin merge of Sempre's copy: 1010 now sells the real Nova Safra.
	if _, err := db.Exec(`UPDATE partner_brands SET brand_id = '00000000-0000-0000-0000-0000000000c2' WHERE code = '1010'`); err != nil {
		t.Fatalf("moving the code: %v", err)
	}
	if err := goose.DownTo(db, MigrationsDir(), 26); err == nil {
		t.Fatal("down succeeded although a code sells another row's brand")
	}
}
```

- [ ] **Step 3: Run it to verify it fails**

Run the integration block from Global Constraints, but with `go test -tags integration -p 1 -count=1 -v -run TestMigration00027 ./internal/testutil/`.
Expected: `FAIL` — `migrating scratch database to 27`/`goose.UpTo(...27)` reports no migration 27 (or `no next version found`). It must be a FAIL, not a SKIP.

- [ ] **Step 4: Write the migration**

Create `api/internal/db/migrations/00027_split_brands_from_partner_brands.sql`:

```sql
-- +goose Up
-- +goose StatementBegin
-- The product leaves partner_brands, which keeps only who sells which brand and the
-- code that proves it; that row stays the brand session's subject.
CREATE TABLE brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    logo_image_id UUID NOT NULL REFERENCES images(id),
    logo_plate TEXT NOT NULL DEFAULT 'light' CHECK (logo_plate IN ('light', 'dark')),
    can_sell_brs BOOLEAN NOT NULL DEFAULT false,
    is_default_brs_brand BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT brands_default_brs_must_sell_brs CHECK (NOT is_default_brs_brand OR can_sell_brs)
);

-- Every row was its own product, so the product keeps the row's id and every
-- brand_standards value and session subject stays valid unchanged.
INSERT INTO brands (id, partner_id, name, logo_image_id, logo_plate, can_sell_brs, is_default_brs_brand, created_at, updated_at)
SELECT id, partner_id, name, logo_image_id, logo_plate, can_sell_brs, is_default_brs_brand, created_at, updated_at
FROM partner_brands;

CREATE INDEX idx_brands_partner_id ON brands(partner_id);
CREATE INDEX idx_brands_logo_image_id ON brands(logo_image_id);
CREATE UNIQUE INDEX brands_one_default_brs ON brands (is_default_brs_brand) WHERE is_default_brs_brand;

ALTER TABLE partner_brands ADD COLUMN brand_id UUID;
UPDATE partner_brands SET brand_id = id;
-- NO ACTION, checked at the end of the statement: deleting an owner cascades its own
-- codes first, and only another partner's code still selling the brand refuses it.
ALTER TABLE partner_brands
    ALTER COLUMN brand_id SET NOT NULL,
    ADD CONSTRAINT partner_brands_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id),
    ADD CONSTRAINT partner_brands_partner_brand_unique UNIQUE (partner_id, brand_id);
CREATE INDEX idx_partner_brands_brand_id ON partner_brands(brand_id);

ALTER TABLE brand_standards DROP CONSTRAINT brand_standards_partner_brand_id_fkey;
ALTER TABLE brand_standards RENAME COLUMN partner_brand_id TO brand_id;
ALTER TABLE brand_standards RENAME CONSTRAINT brand_standards_partner_brand_id_name_key TO brand_standards_brand_id_name_key;
ALTER INDEX idx_brand_standards_partner_brand_id RENAME TO idx_brand_standards_brand_id;
ALTER TABLE brand_standards
    ADD CONSTRAINT brand_standards_brand_id_fkey FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE;

DROP INDEX one_default_brs_brand;
DROP INDEX idx_partner_brands_logo_image_id;
ALTER TABLE partner_brands
    DROP CONSTRAINT default_brs_brand_must_sell_brs,
    DROP COLUMN name,
    DROP COLUMN logo_image_id,
    DROP COLUMN logo_plate,
    DROP COLUMN can_sell_brs,
    DROP COLUMN is_default_brs_brand;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
-- Lossless only while codes and brands pair one to one under shared ids; past that
-- there is no right answer to which copy keeps the standards.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM partner_brands WHERE brand_id <> id)
       OR EXISTS (SELECT 1 FROM brands b WHERE NOT EXISTS (SELECT 1 FROM partner_brands pb WHERE pb.id = b.id)) THEN
        RAISE EXCEPTION 'cannot fold brands back into partner_brands: a code sells another row''s brand, or a brand has no same-id code';
    END IF;
END $$;

ALTER TABLE partner_brands
    ADD COLUMN name TEXT,
    ADD COLUMN logo_image_id UUID REFERENCES images(id),
    ADD COLUMN logo_plate TEXT NOT NULL DEFAULT 'light' CHECK (logo_plate IN ('light', 'dark')),
    ADD COLUMN can_sell_brs BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN is_default_brs_brand BOOLEAN NOT NULL DEFAULT false;

UPDATE partner_brands pb
SET name = b.name,
    logo_image_id = b.logo_image_id,
    logo_plate = b.logo_plate,
    can_sell_brs = b.can_sell_brs,
    is_default_brs_brand = b.is_default_brs_brand
FROM brands b
WHERE b.id = pb.brand_id;

ALTER TABLE partner_brands
    ALTER COLUMN name SET NOT NULL,
    ALTER COLUMN logo_image_id SET NOT NULL,
    ADD CONSTRAINT default_brs_brand_must_sell_brs CHECK (NOT is_default_brs_brand OR can_sell_brs);
CREATE UNIQUE INDEX one_default_brs_brand ON partner_brands (is_default_brs_brand) WHERE is_default_brs_brand;
CREATE INDEX idx_partner_brands_logo_image_id ON partner_brands(logo_image_id);

ALTER TABLE brand_standards DROP CONSTRAINT brand_standards_brand_id_fkey;
ALTER INDEX idx_brand_standards_brand_id RENAME TO idx_brand_standards_partner_brand_id;
ALTER TABLE brand_standards RENAME CONSTRAINT brand_standards_brand_id_name_key TO brand_standards_partner_brand_id_name_key;
ALTER TABLE brand_standards RENAME COLUMN brand_id TO partner_brand_id;
ALTER TABLE brand_standards
    ADD CONSTRAINT brand_standards_partner_brand_id_fkey FOREIGN KEY (partner_brand_id) REFERENCES partner_brands(id) ON DELETE CASCADE;

DROP INDEX idx_partner_brands_brand_id;
ALTER TABLE partner_brands
    DROP CONSTRAINT partner_brands_partner_brand_unique,
    DROP COLUMN brand_id;
DROP TABLE brands;
-- +goose StatementEnd
```

If Step 5 fails on a constraint or index name (`brand_standards_partner_brand_id_fkey`, `..._name_key`, `one_default_brs_brand`, `idx_partner_brands_logo_image_id`), read the real names with `$RT exec postgres psql -U postgres -d <scratch or test db> -c '\d brand_standards'` against a database migrated to 26 and correct the SQL; do not drop by guess.

- [ ] **Step 5: Run it to verify it passes**

Same command as Step 3. Expected: three `ok`/PASS lines for `TestMigration00027_*`, zero `SKIP`.

- [ ] **Step 6: Commit (if commits are on)**

```bash
git add api/internal/db/migrations/00027_split_brands_from_partner_brands.sql api/internal/testutil/db.go api/internal/testutil/migration_00027_integration_test.go
git commit -m "feat(api): split the product out of partner_brands"
```

---

### Task 3: Schema switch — the API on the new tables, same behaviour

The largest task, because Go compiles the generated querier as one unit: once `sqlc generate` runs, every package reading a removed column must change in the same step. Behaviour stays what it was, re-pointed: products live in `brands`, codes in `partner_brands`, and a session's partner is the seller.

**Files:**
- Modify: `api/internal/db/queries/partner_brands.sql` (rewrite), `standards.sql`, `images.sql`, `partners.sql`
- Create: `api/internal/db/queries/brands.sql`
- Regenerate: `api/internal/db/sqlc/` (via `sqlc generate`)
- Move: `api/internal/partner_brands/{brs_test.go,refresh_policy_test.go,mapper_test.go}` → `api/internal/brand/` with `git mv`
- Create: `api/internal/brand/{model.go,dto.go,mapper.go,service.go,handler.go,signals.go}`
- Rewrite: `api/internal/partner_brands/{model.go,dto.go,mapper.go,service.go,handler.go,service_test.go,revocation_policy_test.go,code_revocation_integration_test.go}`
- Modify: `api/internal/partner_brands/auth/{model.go,dto.go,mapper.go,store.go,service.go,mapper_test.go,service_test.go,handler_test.go}`
- Modify: `api/internal/feedback/service.go` (`resolveReporter` reads the brand's name through the code)
- Modify: `api/internal/standard/{model.go,dto.go,mapper.go,service.go,handler.go,handler_test.go}`
- Modify: `api/internal/partner/{handler.go,service.go,mapper.go,model.go,dto.go,mapper_test.go}` (drop dead `ListPartnersWithBrands`, add `codesCount`)
- Modify: `api/internal/server/routes.go`
- Modify: `api/internal/server/integration_test.go`

**Interfaces:**
- Consumes: Task 1's errors and helpers; Task 2's schema.
- Produces (later tasks and the frontends rely on these):
  - `brand.NewBrandService(db helpers.PGXTransactor, q sqlc.Querier, e brand.SessionSignaller, img *image.ImageService) *brand.BrandService`
  - `(*brand.BrandService).CreateBrand(ctx, actorID, partnerID uuid.UUID, req BrandCreateRequest, logo io.Reader) (BrandModel, error)`, `UpdateBrand(ctx, actorID, brandID uuid.UUID, req BrandUpdateRequest, logo io.Reader) (BrandModel, error)`, `DeleteBrand(ctx, actorID, brandID uuid.UUID) error`, `ListBrands(ctx) ([]BrandModel, error)`, `ListBrandsByPartnerID(ctx, partnerID) ([]BrandModel, error)`, `GetBrandByID(ctx, id) (BrandModel, error)`, `ResolveBrsBrandForSession(ctx, partnerBrandID) (BrsBrandModel, error)`, `ResolveBrsBrandIDForSession(ctx, partnerBrandID) (uuid.UUID, error)`, `ResolveSessionBrandID(ctx, partnerBrandID) (uuid.UUID, error)`, `GetDefaultBrsBrandInfo(ctx) (DefaultBrsBrandInfoModel, error)`
  - `brand.SessionSignaller` interface: `Broadcast(sqlc.Event)`, `RevokeSessions(subjectType, subjectID string)`, `RefreshSessions(subjectType, subjectID string)`, `RefreshAllSessions(subjectType string)` — `*sse.EventService` satisfies it.
  - `partnerbrands.NewPartnerBrandService(db helpers.PGXTransactor, q sqlc.Querier, e partnerbrands.SessionSignaller) *partnerbrands.PartnerBrandService` with `CreatePartnerBrand(ctx, actorID, req PartnerBrandCreateRequest)`, `UpdatePartnerBrand(ctx, actorID, id, req PartnerBrandUpdateRequest)`, `DeletePartnerBrand(ctx, actorID, id)`, `ListPartnerBrands(ctx)`, `GetPartnerBrandByID(ctx, id)`, `SuggestPartnerBrandCode(ctx)`, `GetLoginAnalyticsBreakdown(ctx, id)`.
  - Wire shapes: `BrandResponse` (`id, partner_id, name, logo_image_id, logo_image, logo_plate, can_sell_brs, is_default_brs_brand, codes_count, created_at, updated_at`); `PartnerBrandResponse` (`id, partner_id, brand_id, code, active_sessions, created_at, updated_at`); `AuthBrandResponse` gains `brand_id`; `BrsBrandResponse` gains `brand_logo_plate`; standards' `partner_brand_id` becomes `brand_id`; partner `metadata` gains `codesCount`.
  - Routes (all staff-only unless marked): `GET /brands`, `GET|PATCH|DELETE /brands/{id}`, `GET /brands/default-brs-brand`, `POST|GET /partners/{id}/brands`, `GET|POST /brands/{id}/standards`, `GET /brands/standards`, `GET|POST /partner-brands`, `GET /partner-brands/code/suggest`, `GET|PATCH|DELETE /partner-brands/{id}`, `GET /partner-brands/{id}/login-analytics`; brand-only `GET /brs-brand`, `GET /standards`, `GET /standards/brs` unchanged.
  - SSE entities: product writes `brands`, code writes `partner_brands`.

- [ ] **Step 1: Write the failing integration tests for the new shape**

In `api/internal/server/integration_test.go`, replace the `createdBrand` type and `createBrand` helper so every existing test keeps a product *and* its owner's code:

```go
type createdBrand struct {
	ID          string `json:"id"` // the product
	LogoImageID string `json:"logo_image_id"`
	// The owner's code, the session subject; filled by createBrand, never decoded.
	CodeID string `json:"-"`
	Code   string `json:"-"`
}

func (e *testEnv) createBrand(t *testing.T, owner *http.Client, partnerID, name, code string) createdBrand {
	t.Helper()
	resp, body := e.doMultipart(t, owner, http.MethodPost, "/partners/"+partnerID+"/brands",
		map[string]string{"name": name},
		"logo", "logo.png", testutil.PNGBytes(64, 64),
	)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating brand failed: %d %s", resp.StatusCode, body.Error)
	}
	b := mustField[createdBrand](t, body.Data)
	c := e.createCode(t, owner, partnerID, b.ID, code)
	b.CodeID, b.Code = c.ID, c.Code
	return b
}

type createdCode struct {
	ID        string `json:"id"`
	PartnerID string `json:"partner_id"`
	BrandID   string `json:"brand_id"`
	Code      string `json:"code"`
}

func (e *testEnv) createCode(t *testing.T, owner *http.Client, partnerID, brandID, code string) createdCode {
	t.Helper()
	resp, body := e.doJSON(t, owner, http.MethodPost, "/partner-brands", map[string]string{
		"partner_id": partnerID, "brand_id": brandID, "code": code,
	})
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("creating code failed: %d %s", resp.StatusCode, body.Error)
	}
	return mustField[createdCode](t, body.Data)
}
```

Then update the call sites mechanically, using this rule: **a value used as a session subject becomes `brand.CodeID`; a value used as a product stays `brand.ID`.**

| Old call | New call |
|---|---|
| `GET /partnerbrands/{brand.ID}` | `GET /brands/{brand.ID}` |
| `PATCH /partnerbrands/{id}` with `name`, `logo`, `logo_plate`, `can_sell_brs`, `is_default_brs_brand` (`setBrandLogo`, `setBrandBrsFlags`, `TestBrs_*`, `TestPartnerBrandCRUD` rename) | `PATCH /brands/{brand.ID}` (multipart, same fields) |
| `PATCH /partnerbrands/{id}` with `code`/`revoke_sessions` | `PATCH /partner-brands/{brand.CodeID}` as **JSON** `{"code": "...", "revoke_sessions": true}` |
| `DELETE /partnerbrands/{id}` | `DELETE /brands/{brand.ID}` |
| `GET /partnerbrands/code/suggest` | `GET /partner-brands/code/suggest` |
| `GET /partnerbrands` | `GET /brands` |
| `GET /partnerbrands/{id}/login-analytics` | `GET /partner-brands/{brand.CodeID}/login-analytics` |
| `/partner-brands/{id}/standards`, `/partner-brands/standards` | `/brands/{brand.ID}/standards`, `/brands/standards` |
| `me.ID != brand.ID` in `TestAuth_BrandLoginAndMe` | `me.ID != brand.CodeID` |
| refresh-token/session counts keyed by brand id | keyed by `brand.CodeID` |
| JSON field `partner_brand_id` read from standards | `brand_id` |

In `TestPartnerBrandCRUD`, the duplicate-code check becomes a direct `e.doJSON(t, owner, http.MethodPost, "/partner-brands", …)` reusing a taken code (`createCode` fails the test on anything but 201), expecting 409; assert the body's `code` is `brand_code_unavailable` (`apiResponse` already decodes `code`).

Add the reseller tests at the end of the file:

```go
// A store reselling another partner's brand: its code's session is the store, the
// brand is the owner's, and the standards are the owner's.
func TestReseller_LoginSeesOwnerStandardsAndSellerPartner(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createStandard(t, owner, pa.ID, map[string]any{"name": "Incrustada"})
	code := e.createCode(t, owner, vetmais.ID, pa.ID, "4321")

	store := e.newClient(t)
	resp, body := e.doJSON(t, store, http.MethodPost, "/auth/brand/login", map[string]string{"code": "4321"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reseller login failed: %d %s", resp.StatusCode, body.Error)
	}
	me := mustField[struct {
		ID        string `json:"id"`
		PartnerID string `json:"partner_id"`
		BrandID   string `json:"brand_id"`
		Name      string `json:"name"`
	}](t, body.Data)
	if me.ID != code.ID || me.PartnerID != vetmais.ID || me.BrandID != pa.ID || me.Name != "Ponto Alto" {
		t.Fatalf("session: got %+v", me)
	}

	resp, body = e.doJSON(t, store, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("session standards: %d %s", resp.StatusCode, body.Error)
	}
	standards := mustField[[]struct {
		Name string `json:"name"`
	}](t, body.Data)
	if len(standards) != 1 || standards[0].Name != "Incrustada" {
		t.Fatalf("reseller standards: got %+v, want the owner's one", standards)
	}
}

// An app built before the split reads these exact fields; they must keep meaning
// the same things.
func TestReseller_SessionShapeIsBackwardCompatible(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Acme", "acme")
	b := e.createBrand(t, owner, p.ID, "Acme Brand", "2468")

	client := e.newClient(t)
	_, body := e.doJSON(t, client, http.MethodPost, "/auth/brand/login", map[string]string{"code": "2468"})
	raw := mustField[map[string]any](t, body.Data)
	for _, k := range []string{"id", "partner_id", "logo_image_id", "logo_plate", "name", "code", "can_sell_brs", "created_at", "brand_id"} {
		if _, ok := raw[k]; !ok {
			t.Errorf("session response lacks %q", k)
		}
	}
	if raw["code"] != "2468" || raw["logo_image_id"] != b.LogoImageID {
		t.Fatalf("session response: %+v", raw)
	}
}

// Review Focus 1: a code for an unlicensed brand resolves BRS to the default brand.
func TestReseller_UnlicensedCodeFallsBackToDefaultBrs(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	alvorada := e.createPartner(t, owner, "Alvorada", "alvorada")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createBrand(t, owner, alvorada.ID, "Albor", "3333")

	client := e.newClient(t)
	e.doJSON(t, client, http.MethodPost, "/auth/brand/login", map[string]string{"code": "3333"})
	resp, _ := e.doJSON(t, client, http.MethodGet, "/brs-brand", nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("no default holder yet: expected 404, got %d", resp.StatusCode)
	}

	e.setBrandBrsFlags(t, owner, pa.ID, map[string]string{"can_sell_brs": "true", "is_default_brs_brand": "true"})
	resp, body := e.doJSON(t, client, http.MethodGet, "/brs-brand", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("brs-brand: %d %s", resp.StatusCode, body.Error)
	}
	got := mustField[struct {
		ID             string `json:"id"`
		BrandLogoPlate string `json:"brand_logo_plate"`
	}](t, body.Data)
	if got.ID != pa.ID || got.BrandLogoPlate != "light" {
		t.Fatalf("resolved BRS brand: %+v, want Ponto Alto with its plate", got)
	}
}

// A store signs its own logo and the brand's, never the owner's: the owner is
// visible only as the default BRS holder's partner, which Basso is not here.
func TestReseller_PresignSeesSellerAndBrandNotOwner(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createCode(t, owner, vetmais.ID, pa.ID, "4321")
	bassoLogo := e.setPartnerLogo(t, owner, basso.ID, 201)
	vetmaisLogo := e.setPartnerLogo(t, owner, vetmais.ID, 202)
	paLogo := e.setBrandLogo(t, owner, pa.ID, 203)
	store := e.loginBrand(t, "4321")

	for what, id := range map[string]string{"its seller's logo": vetmaisLogo, "its brand's logo": paLogo} {
		if resp, body := e.doJSON(t, store, http.MethodGet, "/images/"+id+"/url", nil); resp.StatusCode != http.StatusOK {
			t.Fatalf("a reseller presigning %s: %d %s", what, resp.StatusCode, body.Error)
		}
	}
	if resp, _ := e.doJSON(t, store, http.MethodGet, "/images/"+bassoLogo+"/url", nil); resp.StatusCode != http.StatusNotFound {
		t.Fatalf("a reseller presigned the owner's logo: %d", resp.StatusCode)
	}
}
```

Every brand and partner these helpers create shares one 64×64 logo (uploads deduplicate by hash), which is why the test sets distinct logos before asserting on them.

- [ ] **Step 2: Run them to verify they fail**

Run the integration block from Global Constraints with `-run 'TestReseller|TestAuth_BrandLoginAndMe|TestPartnerBrandCRUD|TestSecurity_BrandPresign' ./internal/server/`.
Expected: FAIL — `creating code failed: 404` (no `/partner-brands` route) or a 500 from queries still reading dropped columns. Not SKIP.

- [ ] **Step 3: Rewrite the queries**

Replace `api/internal/db/queries/partner_brands.sql` with:

```sql
-- name: CreatePartnerBrand :one
INSERT INTO partner_brands (partner_id, brand_id, code)
VALUES ($1, $2, $3)
RETURNING *;

-- name: ListPartnerBrands :many
SELECT
    pb.*,
    COALESCE(rt.active_sessions, 0)::int AS active_sessions
FROM partner_brands pb
LEFT JOIN (
    SELECT subject_id, COUNT(*) AS active_sessions
    FROM refresh_tokens
    WHERE subject_type = 'partner_brand' AND expires_at > now()
    GROUP BY subject_id
) rt ON rt.subject_id = pb.id
ORDER BY pb.created_at DESC;

-- name: GetPartnerBrandByID :one
SELECT
    pb.*,
    COALESCE(rt.active_sessions, 0)::int AS active_sessions
FROM partner_brands pb
LEFT JOIN (
    SELECT subject_id, COUNT(*) AS active_sessions
    FROM refresh_tokens
    WHERE subject_type = 'partner_brand' AND expires_at > now()
    GROUP BY subject_id
) rt ON rt.subject_id = pb.id
WHERE pb.id = $1;

-- name: UpdatePartnerBrand :one
UPDATE partner_brands
SET brand_id = $2, code = $3, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: DeletePartnerBrand :exec
DELETE FROM partner_brands WHERE id = $1;

-- name: CheckPartnerBrandCodeExists :one
SELECT EXISTS (
    SELECT 1 FROM partner_brands WHERE code = $1
);

-- The session's view: the code, the brand it sells and the seller's state.
-- name: GetBrandSessionByCode :one
SELECT
    pb.id, pb.partner_id, pb.brand_id, pb.code, pb.created_at, pb.updated_at,
    b.name, b.logo_image_id, b.logo_plate, b.can_sell_brs,
    p.is_active AS partner_is_active,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partner_brands pb
JOIN brands b ON b.id = pb.brand_id
JOIN partners p ON p.id = pb.partner_id
LEFT JOIN images i ON i.id = b.logo_image_id
WHERE pb.code = $1;

-- name: GetBrandSessionByID :one
SELECT
    pb.id, pb.partner_id, pb.brand_id, pb.code, pb.created_at, pb.updated_at,
    b.name, b.logo_image_id, b.logo_plate, b.can_sell_brs,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash
FROM partner_brands pb
JOIN brands b ON b.id = pb.brand_id
LEFT JOIN images i ON i.id = b.logo_image_id
WHERE pb.id = $1;

-- name: GetSessionBrandID :one
SELECT brand_id FROM partner_brands WHERE id = $1;

-- The seller's state, not the owner's: deactivating Basso must not end a store's code.
-- name: GetSellerActiveByPartnerBrandID :one
SELECT p.is_active
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.id = $1;

-- name: GetPartnerBrandSellerID :one
SELECT partner_id FROM partner_brands WHERE id = $1;

-- name: GetBrandSessionGuardByID :one
SELECT p.is_active, pb.sessions_revoked_at
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.id = $1;

-- Second precision on purpose: compared against a JWT iat, which has no finer.
-- name: RevokeBrandSessions :exec
UPDATE partner_brands
SET sessions_revoked_at = date_trunc('second', NOW()), updated_at = NOW()
WHERE id = $1;

-- name: ListPartnerBrandIDsByBrandID :many
SELECT id FROM partner_brands WHERE brand_id = $1;

-- name: ListPartnerBrandIDsByPartnerID :many
SELECT id FROM partner_brands WHERE partner_id = $1;
```

Create `api/internal/db/queries/brands.sql`:

```sql
-- name: CreateBrand :one
INSERT INTO brands (partner_id, name, logo_image_id, can_sell_brs, is_default_brs_brand, logo_plate)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: ListBrands :many
SELECT
    b.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    (SELECT COUNT(*) FROM partner_brands pb WHERE pb.brand_id = b.id)::int AS codes_count
FROM brands b
LEFT JOIN images i ON i.id = b.logo_image_id
ORDER BY b.name ASC;

-- name: ListBrandsByPartnerID :many
SELECT
    b.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    (SELECT COUNT(*) FROM partner_brands pb WHERE pb.brand_id = b.id)::int AS codes_count
FROM brands b
LEFT JOIN images i ON i.id = b.logo_image_id
WHERE b.partner_id = $1
ORDER BY b.created_at DESC;

-- name: GetBrandByID :one
SELECT
    b.*,
    i.storage_key AS logo_storage_key,
    i.mime_type   AS logo_mime_type,
    i.width       AS logo_width,
    i.height      AS logo_height,
    i.hash        AS logo_hash,
    (SELECT COUNT(*) FROM partner_brands pb WHERE pb.brand_id = b.id)::int AS codes_count
FROM brands b
LEFT JOIN images i ON i.id = b.logo_image_id
WHERE b.id = $1;

-- name: UpdateBrand :one
UPDATE brands
SET
    partner_id           = $2,
    name                 = $3,
    logo_image_id        = $4,
    can_sell_brs         = $5,
    is_default_brs_brand = $6,
    logo_plate           = $7,
    updated_at           = NOW()
WHERE id = $1
RETURNING *;

-- name: DeleteBrand :exec
DELETE FROM brands WHERE id = $1;

-- The owner's own codes go with its brand; another partner's code makes the
-- following DeleteBrand fail on partner_brands_brand_id_fkey.
-- name: DeleteOwnerCodesForBrand :many
DELETE FROM partner_brands pb
USING brands b
WHERE b.id = $1 AND pb.brand_id = b.id AND pb.partner_id = b.partner_id
RETURNING pb.id;

-- name: ClearDefaultBrsBrand :exec
UPDATE brands SET is_default_brs_brand = false, updated_at = NOW()
WHERE is_default_brs_brand;

-- name: GetDefaultBrsBrand :one
SELECT b.id, b.name, b.logo_image_id, b.logo_plate, p.logo_image_id AS partner_logo_image_id
FROM brands b
JOIN partners p ON p.id = b.partner_id
WHERE b.is_default_brs_brand;

-- name: GetBrsBrandForPartnerBrand :one
SELECT b.id, b.name, b.can_sell_brs, b.logo_image_id, b.logo_plate, p.logo_image_id AS partner_logo_image_id
FROM partner_brands pb
JOIN brands b ON b.id = pb.brand_id
JOIN partners p ON p.id = b.partner_id
WHERE pb.id = $1;
```

In `standards.sql`, replace every `partner_brand_id` with `brand_id` and every `partner_brands pb` join with `brands b` (aliases and selected columns follow: `ListSharingBrands` selects `b.id, b.name`; `ListAllBrandStandards` selects `bs.brand_id, b.name AS brand_name` and orders by `b.name`). `CreateBrandStandard`'s column list becomes `(brand_id, pms_set_id, name, created_by, updated_by)`.

In `images.sql`, replace `IsImageVisibleToBrand` and the `partner_brands` arm of `CheckImageIsReferenced`:

```sql
-- name: IsImageVisibleToBrand :one
-- A brand session (brand_id is its partner_brands id) may resolve its seller's logo
-- and its brand's, plus the default BRS brand's logo and its owner's.
SELECT EXISTS (
    SELECT 1
    FROM partner_brands pb
    JOIN partners p ON p.id = pb.partner_id
    JOIN brands b ON b.id = pb.brand_id
    WHERE pb.id = sqlc.arg(brand_id)
      AND sqlc.arg(image_id) IN (b.logo_image_id, p.logo_image_id)

    UNION ALL

    SELECT 1
    FROM brands b
    JOIN partners p ON p.id = b.partner_id
    WHERE b.is_default_brs_brand
      AND sqlc.arg(image_id) IN (b.logo_image_id, p.logo_image_id)
) AS visible;
```

and in `CheckImageIsReferenced` change `FROM partner_brands pb WHERE pb.logo_image_id = ...` to `FROM brands b WHERE b.logo_image_id = sqlc.arg(image_id)`.

In `partners.sql`: delete `ListPartnersWithBrands`. In each of `GetPartnerByID`, `GetPartnerBySlug`, `ListPartners`, replace the `brand_counts` CTE and the metadata expression with:

```sql
WITH brand_counts AS (
    SELECT partner_id, COUNT(*)::int AS brands_count
    FROM brands
    GROUP BY partner_id
), code_counts AS (
    SELECT partner_id, COUNT(*)::int AS codes_count
    FROM partner_brands
    GROUP BY partner_id
)
```

```sql
    (
      COALESCE(p.metadata, '{}'::jsonb) ||
      jsonb_build_object(
        'brandsCount', COALESCE(bc.brands_count, 0),
        'codesCount', COALESCE(cc.codes_count, 0)
      )
    )::jsonb AS metadata,
```

and add `LEFT JOIN code_counts cc ON cc.partner_id = p.id` next to the `brand_counts` join.

Run: `cd api && sqlc generate` — Expected: no output, `internal/db/sqlc/` regenerated. `go build ./...` now fails across `partner_brands`, `standard`, `partner`, `server`: that is the list the next steps fix.

- [ ] **Step 4: Create the `brand` package**

`git mv api/internal/partner_brands/brs_test.go api/internal/partner_brands/refresh_policy_test.go api/internal/partner_brands/mapper_test.go api/internal/brand/` then change their `package` line to `package brand`.

`api/internal/brand/signals.go`:

```go
package brand

import "github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"

// The slice of sse.EventService this package calls; an interface so integration
// tests can record which sessions were told.
type SessionSignaller interface {
	Broadcast(e sqlc.Event)
	RevokeSessions(subjectType, subjectID string)
	RefreshSessions(subjectType, subjectID string)
	RefreshAllSessions(subjectType string)
}
```

`api/internal/brand/model.go`:

```go
package brand

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type BrandModel struct {
	ID                uuid.UUID
	PartnerID         uuid.UUID
	Name              string
	LogoImageID       uuid.UUID
	LogoImage         *image.ImageSummaryModel
	LogoPlate         string
	CanSellBrs        bool
	IsDefaultBrsBrand bool
	// Codes selling this brand, the owner's included. Read queries only.
	CodesCount int
	CreatedAt  time.Time
	UpdatedAt  time.Time
}

type DefaultBrsBrandInfoModel struct {
	ID   uuid.UUID
	Name string
}

// Whose logos watermark a BRS report: the session's brand when licensed, else the
// single designated default.
type BrsBrandModel struct {
	ID                 uuid.UUID
	Name               string
	PartnerLogoImageID uuid.UUID
	BrandLogoImageID   uuid.UUID
	BrandLogoPlate     string
}
```

`api/internal/brand/dto.go`:

```go
package brand

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type BrandCreateRequest struct {
	Name string `json:"name" validate:"required,min=1"`
	// Validated by image.ResolveLogoPlate, not a tag: the frontends branch on its code.
	LogoPlate         *string `json:"logo_plate"`
	CanSellBrs        bool    `json:"can_sell_brs"`
	IsDefaultBrsBrand bool    `json:"is_default_brs_brand"`
}

type BrandUpdateRequest struct {
	// A brand changing hands leaves every code that sells it untouched.
	PartnerID         *uuid.UUID `json:"partner_id"`
	Name              *string    `json:"name" validate:"omitempty,min=1"`
	LogoPlate         *string    `json:"logo_plate"`
	CanSellBrs        *bool      `json:"can_sell_brs"`
	IsDefaultBrsBrand *bool      `json:"is_default_brs_brand"`
}

type BrandResponse struct {
	ID                uuid.UUID                   `json:"id"`
	PartnerID         uuid.UUID                   `json:"partner_id"`
	Name              string                      `json:"name"`
	LogoImageID       uuid.UUID                   `json:"logo_image_id"`
	LogoImage         *image.ImageSummaryResponse `json:"logo_image,omitempty"`
	LogoPlate         string                      `json:"logo_plate"`
	CanSellBrs        bool                        `json:"can_sell_brs"`
	IsDefaultBrsBrand bool                        `json:"is_default_brs_brand"`
	CodesCount        int                         `json:"codes_count"`
	CreatedAt         string                      `json:"created_at"`
	UpdatedAt         string                      `json:"updated_at"`
}

type BrsBrandResponse struct {
	ID                 uuid.UUID `json:"id"`
	Name               string    `json:"name"`
	PartnerLogoImageID uuid.UUID `json:"partner_logo_image_id"`
	BrandLogoImageID   uuid.UUID `json:"brand_logo_image_id"`
	BrandLogoPlate     string    `json:"brand_logo_plate"`
}

type DefaultBrsBrandInfoResponse struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}
```

`api/internal/brand/mapper.go`:

```go
package brand

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToResponse(m BrandModel) BrandResponse {
	return BrandResponse{
		ID:                m.ID,
		PartnerID:         m.PartnerID,
		Name:              m.Name,
		LogoImageID:       m.LogoImageID,
		LogoImage:         image.ToSummaryResponse(m.LogoImage),
		LogoPlate:         m.LogoPlate,
		CanSellBrs:        m.CanSellBrs,
		IsDefaultBrsBrand: m.IsDefaultBrsBrand,
		CodesCount:        m.CodesCount,
		CreatedAt:         m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:         m.UpdatedAt.Format(time.RFC3339),
	}
}

func ToResponses(models []BrandModel) []BrandResponse {
	out := make([]BrandResponse, len(models))
	for i, m := range models {
		out[i] = ToResponse(m)
	}
	return out
}

// CreateBrand/UpdateBrand rows: RETURNING *, no image join, no count.
func FromRow(b sqlc.Brand) BrandModel {
	return BrandModel{
		ID:                b.ID,
		PartnerID:         b.PartnerID,
		Name:              b.Name,
		LogoImageID:       b.LogoImageID,
		LogoPlate:         b.LogoPlate,
		CanSellBrs:        b.CanSellBrs,
		IsDefaultBrsBrand: b.IsDefaultBrsBrand,
		CreatedAt:         b.CreatedAt,
		UpdatedAt:         b.UpdatedAt,
	}
}

func FromGetByIDRow(r sqlc.GetBrandByIDRow) BrandModel {
	m := FromRow(sqlc.Brand{
		ID: r.ID, PartnerID: r.PartnerID, Name: r.Name, LogoImageID: r.LogoImageID, LogoPlate: r.LogoPlate,
		CanSellBrs: r.CanSellBrs, IsDefaultBrsBrand: r.IsDefaultBrsBrand, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	})
	m.LogoImage = image.SummaryFromJoinFields(r.LogoStorageKey, r.LogoMimeType, r.LogoWidth, r.LogoHeight, r.LogoHash)
	m.CodesCount = int(r.CodesCount)
	return m
}

func FromListRows(rows []sqlc.ListBrandsRow) []BrandModel {
	out := make([]BrandModel, len(rows))
	for i, r := range rows {
		out[i] = FromGetByIDRow(sqlc.GetBrandByIDRow(r))
	}
	return out
}

func FromListByPartnerRows(rows []sqlc.ListBrandsByPartnerIDRow) []BrandModel {
	out := make([]BrandModel, len(rows))
	for i, r := range rows {
		out[i] = FromGetByIDRow(sqlc.GetBrandByIDRow(r))
	}
	return out
}

func ToBrsBrandResponse(m BrsBrandModel) BrsBrandResponse {
	return BrsBrandResponse{
		ID:                 m.ID,
		Name:               m.Name,
		PartnerLogoImageID: m.PartnerLogoImageID,
		BrandLogoImageID:   m.BrandLogoImageID,
		BrandLogoPlate:     m.BrandLogoPlate,
	}
}

func ToDefaultBrsBrandInfoResponse(m DefaultBrsBrandInfoModel) DefaultBrsBrandInfoResponse {
	return DefaultBrsBrandInfoResponse{ID: m.ID, Name: m.Name}
}
```

The `sqlc.GetBrandByIDRow(r)` conversions compile only because the three queries select identical columns; if `sqlc` orders or types a field differently, write the three mappers out field by field instead.

`api/internal/brand/service.go` — port `CreatePartnerBrand`, `UpdatePartnerBrand`, `DeletePartnerBrand`, the list/get functions, `resolveBrsBrand`, `ResolveBrsBrandForSession`, `ResolveBrsBrandIDForSession`, `GetDefaultBrsBrandInfo` and `defaultBrsHolderMoved` from the old `partner_brands/service.go`, with these exact differences:

```go
type BrandService struct {
	db  helpers.PGXTransactor
	q   sqlc.Querier
	e   SessionSignaller
	img *image.ImageService
}

func NewBrandService(db helpers.PGXTransactor, q sqlc.Querier, e SessionSignaller, img *image.ImageService) *BrandService {
	return &BrandService{db: db, q: q, e: e, img: img}
}
```

- `CreateBrand(ctx, actorID, partnerID uuid.UUID, req BrandCreateRequest, logoFile io.Reader)`: same validation, upload and default-clearing as before; insert with `qtx.CreateBrand(ctx, sqlc.CreateBrandParams{PartnerID, Name, LogoImageID, CanSellBrs, IsDefaultBrsBrand, LogoPlate})`; map `helpers.IsForeignKeyViolation(err)` to `myerrors.ErrPartnerNotFound` (deleting the uploaded image first, as the old code does on any insert failure); event `Type: "brand_created", Entity: "brands"`; no code, no unique-violation branch.
- `UpdateBrand(ctx, actorID, brandID uuid.UUID, req BrandUpdateRequest, logoFile io.Reader)`: read with `s.q.GetBrandByID` (no rows → `myerrors.ErrBrandNotFound`); `partnerID := existing.PartnerID; if req.PartnerID != nil { partnerID = *req.PartnerID }`; no code and no revocation; write with `qtx.UpdateBrand(ctx, sqlc.UpdateBrandParams{ID, PartnerID: partnerID, Name, LogoImageID, CanSellBrs, IsDefaultBrsBrand, LogoPlate})`, mapping `IsCheckViolation` → `ErrDefaultBrsBrandMustSellBrs` and `IsForeignKeyViolation` → `ErrPartnerNotFound`; inside the tx read `codeIDs, err := qtx.ListPartnerBrandIDsByBrandID(ctx, brandID)`; event `brand_updated`/`brands`. After the commit:

```go
	s.e.Broadcast(event)
	// Every code selling this brand reads its name, logo and licence through it.
	for _, id := range codeIDs {
		s.e.RefreshSessions(genericauth.PartnerBrandSubjectType, id.String())
	}
	if defaultBrsHolderMoved(req) {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}
```

- `DeleteBrand`: in this task keep it a plain `qtx.DeleteBrand` after `GetBrandByID`, with event `brand_deleted`/`brands` — the owner-codes and resold handling is Task 5, test first.
- `ResolveBrsBrandForSession(ctx, partnerBrandID uuid.UUID)`: read `s.q.GetBrsBrandForPartnerBrand(ctx, partnerBrandID)` instead of `GetBrsBrandByID`; `brsCandidate` gains `BrandLogoPlate string`, filled from `LogoPlate` on both the session row and `GetDefaultBrsBrand`'s row, and copied into `BrsBrandModel.BrandLogoPlate`.
- Add:

```go
// The product a session sells, for the standards it reads.
func (s *BrandService) ResolveSessionBrandID(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error) {
	id, err := s.q.GetSessionBrandID(ctx, partnerBrandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return uuid.Nil, myerrors.ErrBrandNotFound
		}
		return uuid.Nil, fmt.Errorf("getting session brand: %w", err)
	}
	return id, nil
}
```

`api/internal/brand/handler.go` — port the old handler's product methods as `BrandHandler` (`NewBrandHandler(s *BrandService)`): `CreateBrand` (multipart; reads `name`, `logo`, `logo_plate`, `can_sell_brs`, `is_default_brs_brand`; no `code`), `UpdateBrand` (multipart; adds `partner_id` parsed with `uuid.Parse`, 400 `myerrors.ErrInvalidID` when malformed; drops `code`/`revoke_sessions`), `DeleteBrand`, `ListBrands`, `ListBrandsByPartnerID`, `GetBrandByID`, `GetBrsBrand` (subject id → `ResolveBrsBrandForSession`), `GetDefaultBrsBrandInfo`. Each writes `ToResponse`/`ToResponses`/`ToBrsBrandResponse` as before.

Fix the moved tests: `refresh_policy_test.go` builds `BrandUpdateRequest`; `mapper_test.go` builds `sqlc.Brand`/`sqlc.GetBrandByIDRow` and asserts `LogoPlate` survives `FromRow`/`FromGetByIDRow`/`ToResponse` (drop its by-code case — that mapper now lives in `partnerauth`); `brs_test.go` compiles unchanged, plus one case asserting the plate rides with the resolved candidate:

```go
	t.Run("the resolved brand's plate rides along", func(t *testing.T) {
		got, err := resolveBrsBrand(brsCandidate{CanSellBrs: true, BrandLogoPlate: "dark"}, nil)
		if err != nil || got.BrandLogoPlate != "dark" {
			t.Fatalf("got %+v, %v", got, err)
		}
	})
```

- [ ] **Step 5: Narrow `partner_brands` to codes**

Rewrite `api/internal/partner_brands/model.go`:

```go
package partnerbrands

import (
	"time"

	"github.com/google/uuid"
)

// A partner selling a brand, and the code that proves it. The brand session's subject.
type PartnerBrandModel struct {
	ID        uuid.UUID
	PartnerID uuid.UUID
	BrandID   uuid.UUID
	Code      string
	// Unexpired refresh tokens, this codebase's session record. Read queries only.
	ActiveSessions int
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

// One browser/OS/device/location bucket of a code's login history, and its count.
type LoginAnalyticsBreakdownModel struct {
	Browser    string
	Os         string
	DeviceType string
	GeoCountry string
	GeoState   string
	GeoCity    string
	EventCount int
}
```

Rewrite `dto.go`:

```go
package partnerbrands

import "github.com/google/uuid"

type PartnerBrandCreateRequest struct {
	PartnerID uuid.UUID `json:"partner_id" validate:"required"`
	BrandID   uuid.UUID `json:"brand_id"   validate:"required"`
	Code      string    `json:"code"       validate:"required,numeric,len=4"`
}

// The seller never changes: a code given to the wrong store is deleted, so its
// sessions cannot move between stores.
type PartnerBrandUpdateRequest struct {
	BrandID *uuid.UUID `json:"brand_id"`
	Code    *string    `json:"code" validate:"omitempty,numeric,len=4"`
	// Only consulted when the code actually changes. Absent means revoke: a code
	// rotated because it leaked must not leave the old sessions alive by default.
	RevokeSessions *bool `json:"revoke_sessions"`
}

type PartnerBrandResponse struct {
	ID             uuid.UUID `json:"id"`
	PartnerID      uuid.UUID `json:"partner_id"`
	BrandID        uuid.UUID `json:"brand_id"`
	Code           string    `json:"code"`
	ActiveSessions int       `json:"active_sessions"`
	CreatedAt      string    `json:"created_at"`
	UpdatedAt      string    `json:"updated_at"`
}

type LoginAnalyticsBreakdownResponse struct {
	Browser    string `json:"browser"`
	Os         string `json:"os"`
	DeviceType string `json:"device_type"`
	GeoCountry string `json:"geo_country"`
	GeoState   string `json:"geo_state"`
	GeoCity    string `json:"geo_city"`
	EventCount int    `json:"event_count"`
}
```

Rewrite `mapper.go`: keep `fromText`, `FromLoginAnalyticsBreakdownRows`, `ToLoginAnalyticsBreakdownResponses` verbatim; replace the rest with:

```go
func ToResponse(m PartnerBrandModel) PartnerBrandResponse {
	return PartnerBrandResponse{
		ID:             m.ID,
		PartnerID:      m.PartnerID,
		BrandID:        m.BrandID,
		Code:           m.Code,
		ActiveSessions: m.ActiveSessions,
		CreatedAt:      m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:      m.UpdatedAt.Format(time.RFC3339),
	}
}

func ToResponses(models []PartnerBrandModel) []PartnerBrandResponse {
	out := make([]PartnerBrandResponse, len(models))
	for i, m := range models {
		out[i] = ToResponse(m)
	}
	return out
}

func FromRow(r sqlc.PartnerBrand) PartnerBrandModel {
	return PartnerBrandModel{
		ID: r.ID, PartnerID: r.PartnerID, BrandID: r.BrandID, Code: r.Code,
		CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	}
}

func FromGetByIDRow(r sqlc.GetPartnerBrandByIDRow) PartnerBrandModel {
	return PartnerBrandModel{
		ID: r.ID, PartnerID: r.PartnerID, BrandID: r.BrandID, Code: r.Code,
		ActiveSessions: int(r.ActiveSessions), CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	}
}

func FromListRows(rows []sqlc.ListPartnerBrandsRow) []PartnerBrandModel {
	out := make([]PartnerBrandModel, len(rows))
	for i, r := range rows {
		out[i] = FromGetByIDRow(sqlc.GetPartnerBrandByIDRow(r))
	}
	return out
}
```

Create `api/internal/partner_brands/signals.go` with the same `SessionSignaller` interface as `brand/signals.go` (package `partnerbrands`).

Rewrite `service.go`, keeping `codeChanged`, `shouldRevokeOnCodeChange`, `brandCodeSpace`, `maxAttempts`, `SuggestPartnerBrandCode` and `GetLoginAnalyticsBreakdown` verbatim:

```go
type PartnerBrandService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  SessionSignaller
}

func NewPartnerBrandService(db helpers.PGXTransactor, q sqlc.Querier, e SessionSignaller) *PartnerBrandService {
	return &PartnerBrandService{db: db, q: q, e: e}
}

// The failed constraint says which field the admin got wrong.
func classifyWriteError(err error) error {
	switch helpers.ConstraintName(err) {
	case "partner_brands_code_key":
		return myerrors.ErrBrandCodeUnavailable
	case "partner_brands_partner_brand_unique":
		return myerrors.ErrPartnerBrandExists
	case "partner_brands_partner_id_fkey":
		return myerrors.ErrPartnerNotFound
	case "partner_brands_brand_id_fkey":
		return myerrors.ErrBrandNotFound
	}
	return fmt.Errorf("writing partner brand: %w", err)
}

func (s *PartnerBrandService) CreatePartnerBrand(ctx context.Context, actorID uuid.UUID, req PartnerBrandCreateRequest) (PartnerBrandModel, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	row, err := qtx.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{
		PartnerID: req.PartnerID, BrandID: req.BrandID, Code: req.Code,
	})
	if err != nil {
		return PartnerBrandModel{}, classifyWriteError(err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "partner_brand_created", Entity: "partner_brands", CreatedBy: actorID,
	})
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("creating event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return PartnerBrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}
	s.e.Broadcast(event)
	return FromRow(row), nil
}

func (s *PartnerBrandService) UpdatePartnerBrand(ctx context.Context, actorID, id uuid.UUID, req PartnerBrandUpdateRequest) (PartnerBrandModel, error) {
	existing, err := s.q.GetPartnerBrandByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerBrandModel{}, myerrors.ErrPartnerBrandNotFound
		}
		return PartnerBrandModel{}, fmt.Errorf("getting code: %w", err)
	}
	code := existing.Code
	if req.Code != nil {
		code = *req.Code
	}
	brandID := existing.BrandID
	if req.BrandID != nil {
		brandID = *req.BrandID
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	// The code is the only credential, so rotating it kills the refresh tokens; the
	// stamp kills the access tokens already out, via RequireActivePartner.
	revoked := shouldRevokeOnCodeChange(existing.Code, req)
	if revoked {
		if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
			SubjectID: id, SubjectType: genericauth.PartnerBrandSubjectType,
		}); err != nil {
			return PartnerBrandModel{}, fmt.Errorf("revoking sessions after code change: %w", err)
		}
		if err := qtx.RevokeBrandSessions(ctx, id); err != nil {
			return PartnerBrandModel{}, fmt.Errorf("stamping session revocation: %w", err)
		}
	}

	row, err := qtx.UpdatePartnerBrand(ctx, sqlc.UpdatePartnerBrandParams{ID: id, BrandID: brandID, Code: code})
	if err != nil {
		return PartnerBrandModel{}, classifyWriteError(err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "partner_brand_updated", Entity: "partner_brands", CreatedBy: actorID,
	})
	if err != nil {
		return PartnerBrandModel{}, fmt.Errorf("creating event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return PartnerBrandModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	if revoked {
		s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String())
	}
	// A moved code's open app refetches its brand and standards; a revoked one is
	// already leaving and ignores this.
	s.e.RefreshSessions(genericauth.PartnerBrandSubjectType, id.String())

	m := FromRow(row)
	m.ActiveSessions = int(existing.ActiveSessions)
	if revoked {
		m.ActiveSessions = 0
	}
	return m, nil
}

func (s *PartnerBrandService) DeletePartnerBrand(ctx context.Context, actorID, id uuid.UUID) error {
	if _, err := s.q.GetPartnerBrandByID(ctx, id); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrPartnerBrandNotFound
		}
		return fmt.Errorf("getting code: %w", err)
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)
	qtx := sqlc.New(tx)

	if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
		SubjectID: id, SubjectType: genericauth.PartnerBrandSubjectType,
	}); err != nil {
		return fmt.Errorf("revoking sessions: %w", err)
	}
	if err := qtx.DeletePartnerBrand(ctx, id); err != nil {
		return fmt.Errorf("deleting code: %w", err)
	}
	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type: "partner_brand_deleted", Entity: "partner_brands", CreatedBy: actorID,
	})
	if err != nil {
		return fmt.Errorf("creating event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("committing transaction: %w", err)
	}
	s.e.Broadcast(event)
	return nil
}

func (s *PartnerBrandService) ListPartnerBrands(ctx context.Context) ([]PartnerBrandModel, error) {
	rows, err := s.q.ListPartnerBrands(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing codes: %w", err)
	}
	return FromListRows(rows), nil
}

func (s *PartnerBrandService) GetPartnerBrandByID(ctx context.Context, id uuid.UUID) (PartnerBrandModel, error) {
	row, err := s.q.GetPartnerBrandByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PartnerBrandModel{}, myerrors.ErrPartnerBrandNotFound
		}
		return PartnerBrandModel{}, fmt.Errorf("getting code: %w", err)
	}
	return FromGetByIDRow(row), nil
}
```

(`DeletePartnerBrand`'s `RevokeSessions` push is Task 4, test first.)

Rewrite `handler.go` as `PartnerBrandHandler` with JSON bodies (`helpers.ParseJSON` + `helpers.ValidateStruct`): `CreatePartnerBrand` (201), `UpdatePartnerBrand`, `DeletePartnerBrand` (204), `ListPartnerBrands`, `GetPartnerBrandByID`, `SuggestPartnerBrandCode`, `GetLoginAnalyticsBreakdown` — each a direct port of the old method's error handling, writing `ToResponse`/`ToResponses`.

Fix `service_test.go`: the fake stubs `ListPartnerBrands` with `[]sqlc.ListPartnerBrandsRow{{ID: id, PartnerID: p, BrandID: b, Code: "1234", ActiveSessions: 2}}` and asserts those fields map; the two `TestListAllPartnerBrands*` tests call `s.ListPartnerBrands` (the service method's new name); `newTestBrandService` becomes `NewPartnerBrandService(nil, q, nil)`. In `revocation_policy_test.go`, the "never mentions the code" case uses `PartnerBrandUpdateRequest{BrandID: &someID}` (declare `someID := uuid.New()`) instead of `Name`. Add a `classifyWriteError` table test:

```go
func TestClassifyWriteError(t *testing.T) {
	cases := map[string]error{
		"partner_brands_code_key":             myerrors.ErrBrandCodeUnavailable,
		"partner_brands_partner_brand_unique": myerrors.ErrPartnerBrandExists,
		"partner_brands_partner_id_fkey":      myerrors.ErrPartnerNotFound,
		"partner_brands_brand_id_fkey":        myerrors.ErrBrandNotFound,
	}
	for constraint, want := range cases {
		got := classifyWriteError(&pgconn.PgError{Code: "23505", ConstraintName: constraint})
		if !errors.Is(got, want) {
			t.Errorf("%s: got %v, want %v", constraint, got, want)
		}
	}
	if got := classifyWriteError(errors.New("boom")); errors.Is(got, myerrors.ErrBrandCodeUnavailable) {
		t.Fatal("an unrelated error was classified as a taken code")
	}
}
```

Rewrite `code_revocation_integration_test.go`'s fixture to create the product and the code through the queries, and keep its three tests with the codes service:

```go
	brand, err := q.CreateBrand(ctx, sqlc.CreateBrandParams{
		PartnerID: partner.ID, Name: "Brand", LogoImageID: logo.ID, LogoPlate: "light",
	})
	if err != nil {
		t.Fatalf("creating brand: %v", err)
	}
	code, err := q.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{
		PartnerID: partner.ID, BrandID: brand.ID, Code: "1111",
	})
	if err != nil {
		t.Fatalf("creating code: %v", err)
	}
```

The refresh token's `SubjectID` is `code.ID`; the fixture's `brandID` field becomes `codeID` (and `sessions()` counts by it), and it gains `partnerID` and `logoID` from `partner.ID` and `logo.ID`; `svc` is `NewPartnerBrandService(pool, q, sse.NewEventService(q, ctx))`; every `UpdatePartnerBrand` call drops its trailing `nil` logo argument and takes `f.codeID`; `TestUpdatePartnerBrand_UnrelatedEditKeepsSessions` becomes a move to a second brand (`q.CreateBrand` a second one, `UpdatePartnerBrand(..., PartnerBrandUpdateRequest{BrandID: &second.ID})`) and still expects the session count unchanged.

- [ ] **Step 6: Re-point brand auth**

`auth/model.go`: `AuthBrandModel` gains `BrandID uuid.UUID` after `PartnerID`. `auth/dto.go`: `AuthBrandResponse` gains `BrandID string \`json:"brand_id"\`` after `PartnerID`. `auth/mapper.go`: `ToAuthBrandResponse` sets `BrandID: b.BrandID.String()`; replace the two row mappers with `FromBrandSessionByCodeRow(row sqlc.GetBrandSessionByCodeRow) AuthBrandModel` and `FromBrandSessionByIDRow(row sqlc.GetBrandSessionByIDRow) AuthBrandModel` — same fields as before plus `BrandID: row.BrandID`. `auth/service.go`: `Login` reads `s.q.GetBrandSessionByCode` and maps with `FromBrandSessionByCodeRow`; the subject id stays `brand.ID` (now the code's id). `auth/store.go`: `ResolveSubject` reads `s.q.GetBrandSessionByID`. These replace `FromGetPartnerBrandByCodeRowToAuthBrandModel` and `FromGetPartnerBrandByIDRowToAuthBrandModel`; delete both. Update `auth/mapper_test.go` to the new row types (and assert `BrandID` survives both). `fakeBrandQuerier` lives in `auth/service_test.go` and `auth/handler_test.go` uses it: its `byCode` map becomes `map[string]sqlc.GetBrandSessionByCodeRow` and its method becomes `GetBrandSessionByCode`, and both files' literals follow.

In `server/routes.go`: `handleSessionMe` reads `s.queries.GetBrandSessionByID` and maps with `partnerauth.FromBrandSessionByIDRow`; the brand refresh callback calls `s.queries.GetSellerActiveByPartnerBrandID`.

In `feedback/service.go` `resolveReporter`, the brand case reads `s.q.GetBrandSessionByID(ctx, subjectID)` instead of `GetPartnerBrandByID`, which no longer carries a name; the format string and the not-found mapping stay.

- [ ] **Step 7: Re-point standards**

`standard/model.go`: `StandardModel.PartnerBrandID` and `StandardWithBrandModel.PartnerBrandID` become `BrandID`. `standard/dto.go`: the two `PartnerBrandID ... json:"partner_brand_id"` fields become `BrandID uuid.UUID \`json:"brand_id"\``. `standard/mapper.go` and `service.go`: follow the renamed sqlc fields (`CreateBrandStandardParams.BrandID`, rows' `.BrandID`). `standard/handler.go`:

```go
// Declared here so this package need not import brand.
type SessionBrandResolver interface {
	ResolveSessionBrandID(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error)
	ResolveBrsBrandIDForSession(ctx context.Context, partnerBrandID uuid.UUID) (uuid.UUID, error)
}
```

The handler's field `brs BrsBrandResolver` becomes `brands SessionBrandResolver` (constructor `NewStandardHandler(service *StandardService, brands SessionBrandResolver)`). `ListForSession` resolves first:

```go
	partnerBrandID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	brandID, err := h.brands.ResolveSessionBrandID(r.Context(), partnerBrandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
```

`ListBrsForSession` calls `h.brands.ResolveBrsBrandIDForSession`. Update `standard/handler_test.go`'s fake resolver to implement both methods.

- [ ] **Step 8: Partners — counts and dead code**

Delete `ListPartnersWithBrands` from `partner/handler.go` and `partner/service.go`; `ToWithBrandsResponse`, `ToWithBrandsResponses`, `FromListWithBrandsRows` and `ToBrandSummaryResponse` from `mapper.go`; `PartnerWithBrandsModel` and `PartnerBrandSummaryModel` from `model.go`; `PartnerWithBrandsResponse` (whose `Brands` field is the only user of `partnerbrands.PartnerBrandSummaryResponse`, which the new `partner_brands/dto.go` no longer declares) from `dto.go`; and the `withBrands` lines from `mapper_test.go`. Use `go build ./internal/partner/` to find any remnant. Nothing routes to it (`routes.go` maps only `ListPartners`), and its query read the dropped `pb.code`.

- [ ] **Step 9: Wire the routes**

In `server/routes.go`, replace the brand service/handler wiring and the brand route block:

```go
	brandService := brand.NewBrandService(s.pool, s.queries, eventService, imageService)
	partnerBrandsService := partnerbrands.NewPartnerBrandService(s.pool, s.queries, eventService)
```

```go
	brandHandler := brand.NewBrandHandler(brandService)
	partnerBrandsHandler := partnerbrands.NewPartnerBrandHandler(partnerBrandsService)
	standardHandler := standard.NewStandardHandler(standardService, brandService)
```

```go
	// Staff-only: a brand session must never list or edit products, or anyone's codes.
	handle("GET    "+api+"/brands", staffOnly(brandHandler.ListBrands))
	handle("GET    "+api+"/brands/default-brs-brand", staffOnly(brandHandler.GetDefaultBrsBrandInfo))
	// A literal segment outranks {id} in ServeMux, so these never reach GetBrandByID.
	handle("GET    "+api+"/brands/standards", staffOnly(standardHandler.ListAll))
	handle("GET    "+api+"/brands/{id}", staffOnly(brandHandler.GetBrandByID))
	handle("PATCH  "+api+"/brands/{id}", staffOnly(brandHandler.UpdateBrand))
	handle("DELETE "+api+"/brands/{id}", staffOnly(brandHandler.DeleteBrand))
	handle("GET    "+api+"/brands/{id}/standards", staffOnly(standardHandler.ListForBrand))
	handle("POST   "+api+"/brands/{id}/standards", staffOnly(standardHandler.Create))
	handle("GET    "+api+"/partners/{id}/brands", staffOnly(brandHandler.ListBrandsByPartnerID))
	handle("POST   "+api+"/partners/{id}/brands", staffOnly(brandHandler.CreateBrand))

	handle("GET    "+api+"/partner-brands", staffOnly(partnerBrandsHandler.ListPartnerBrands))
	handle("POST   "+api+"/partner-brands", staffOnly(partnerBrandsHandler.CreatePartnerBrand))
	handle("GET    "+api+"/partner-brands/code/suggest", staffOnly(partnerBrandsHandler.SuggestPartnerBrandCode))
	handle("GET    "+api+"/partner-brands/{id}", staffOnly(partnerBrandsHandler.GetPartnerBrandByID))
	handle("PATCH  "+api+"/partner-brands/{id}", staffOnly(partnerBrandsHandler.UpdatePartnerBrand))
	handle("DELETE "+api+"/partner-brands/{id}", staffOnly(partnerBrandsHandler.DeletePartnerBrand))
	handle("GET    "+api+"/partner-brands/{id}/login-analytics", staffOnly(partnerBrandsHandler.GetLoginAnalyticsBreakdown))

	// The session decides the brand, so a code only ever resolves its own watermark.
	handle("GET    "+api+"/brs-brand", brandOnly(brandHandler.GetBrsBrand))
```

Delete the old `/partnerbrands...` and `/partner-brands/{id}/standards`, `/partner-brands/standards` lines. Keep the `/standards/...` and brand-only `/standards`, `/standards/brs` lines as they are. Add the `brand` import.

- [ ] **Step 10: Build and run everything**

Run: `.claude/skills/run-sator/scripts/verify-api.sh` — Expected: `OK`.
Run the integration block from Global Constraints over `./...` — Expected: every package `ok`, zero `SKIP`, including `TestReseller_*` and the three `TestMigration00027_*`.

- [ ] **Step 11: Commit (if commits are on)**

Stage exactly the files listed under **Files** for this task (`git add -A api/internal/brand api/internal/partner_brands api/internal/db/queries api/internal/db/sqlc` plus the individually listed `standard`, `partner`, `feedback`, `server` files), then:

```bash
git commit -m "feat(api): read products from brands and codes from partner_brands"
```

---

### Task 4: Codes — move, delete and duplicates

**Files:**
- Modify: `api/internal/partner_brands/service.go` (`DeletePartnerBrand`)
- Create: `api/internal/partner_brands/signals_integration_test.go`
- Modify: `api/internal/server/integration_test.go`

**Interfaces:**
- Consumes: Task 3's `PartnerBrandService`, `SessionSignaller`, `createCode`.
- Produces: deleting a code pushes `session_revoked`; `POST /partner-brands` answers 409 `partner_brand_exists` for a second code on the same pair.

- [ ] **Step 1: Write the failing tests**

Create `api/internal/partner_brands/signals_integration_test.go`:

```go
//go:build integration

package partnerbrands

import (
	"context"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

type recordedSignals struct {
	revoked   []string
	refreshed []string
}

func (r *recordedSignals) Broadcast(sqlc.Event)                       {}
func (r *recordedSignals) RevokeSessions(_ string, id string)          { r.revoked = append(r.revoked, id) }
func (r *recordedSignals) RefreshSessions(_ string, id string)         { r.refreshed = append(r.refreshed, id) }
func (r *recordedSignals) RefreshAllSessions(string)                   {}

// Review Focus 3: Sempre's 1010 moving to the real Nova Safra keeps every device
// signed in and tells the open apps to refetch.
func TestUpdatePartnerBrand_MovingBrandKeepsSessionsAndRefreshes(t *testing.T) {
	f := setupRevocation(t)
	rec := &recordedSignals{}
	svc := NewPartnerBrandService(f.pool, f.q, rec)
	second, err := f.q.CreateBrand(context.Background(), sqlc.CreateBrandParams{
		PartnerID: f.partnerID, Name: "Nova Safra", LogoImageID: f.logoID, LogoPlate: "light",
	})
	if err != nil {
		t.Fatalf("creating second brand: %v", err)
	}

	if _, err := svc.UpdatePartnerBrand(context.Background(), f.actorID, f.codeID, PartnerBrandUpdateRequest{BrandID: &second.ID}); err != nil {
		t.Fatalf("moving the code: %v", err)
	}
	if n := f.sessions(t); n != 1 {
		t.Fatalf("sessions after move: got %d, want 1", n)
	}
	if len(rec.revoked) != 0 || len(rec.refreshed) != 1 || rec.refreshed[0] != f.codeID.String() {
		t.Fatalf("signals: %+v", rec)
	}
}

func TestDeletePartnerBrand_RevokesOpenSessions(t *testing.T) {
	f := setupRevocation(t)
	rec := &recordedSignals{}
	svc := NewPartnerBrandService(f.pool, f.q, rec)

	if err := svc.DeletePartnerBrand(context.Background(), f.actorID, f.codeID); err != nil {
		t.Fatalf("deleting the code: %v", err)
	}
	if n := f.sessions(t); n != 0 {
		t.Fatalf("refresh tokens after delete: got %d, want 0", n)
	}
	if len(rec.revoked) != 1 || rec.revoked[0] != f.codeID.String() {
		t.Fatalf("expected one revoke for the deleted code, got %+v", rec)
	}
}
```

Task 3 gave `revocationFixture` its `codeID`, `partnerID` and `logoID` fields.

Append to `api/internal/server/integration_test.go`:

```go
func TestCodes_SamePartnerAndBrandTwiceConflicts(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createCode(t, owner, vetmais.ID, pa.ID, "4321")

	resp, body := e.doJSON(t, owner, http.MethodPost, "/partner-brands", map[string]string{
		"partner_id": vetmais.ID, "brand_id": pa.ID, "code": "8765",
	})
	if resp.StatusCode != http.StatusConflict || body.Code != "partner_brand_exists" {
		t.Fatalf("expected 409 partner_brand_exists, got %d %q", resp.StatusCode, body.Code)
	}
}

func TestCodes_DeletedCodeLosesAccessAtOnce(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Acme", "acme")
	b := e.createBrand(t, owner, p.ID, "Acme Brand", "2468")
	client := e.loginBrand(t, "2468")

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/partner-brands/"+b.CodeID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting the code: %d %s", resp.StatusCode, body.Error)
	}
	resp, _ = e.doJSON(t, client, http.MethodGet, "/standards", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("a deleted code's session still reads standards: %d", resp.StatusCode)
	}
}
```

- [ ] **Step 2: Run them to verify they fail**

Run the integration block with `-run 'TestUpdatePartnerBrand_Moving|TestDeletePartnerBrand_Revokes|TestCodes_' ./internal/partner_brands/ ./internal/server/`.
Expected: `TestDeletePartnerBrand_RevokesOpenSessions` FAILS with `expected one revoke for the deleted code, got {revoked:[] ...}`; the others PASS already (Task 3 implemented them) — confirm that is why, not a SKIP.

- [ ] **Step 3: Implement**

In `DeletePartnerBrand`, after `s.e.Broadcast(event)`:

```go
	// The guard already fails the next request; this makes an open app leave now.
	s.e.RevokeSessions(genericauth.PartnerBrandSubjectType, id.String())
```

- [ ] **Step 4: Run them to verify they pass**

Same command — Expected: all PASS, zero SKIP. Then `verify-api.sh` — `OK`.

- [ ] **Step 5: Commit (if commits are on)**

```bash
git add api/internal/partner_brands/service.go api/internal/partner_brands/signals_integration_test.go api/internal/partner_brands/code_revocation_integration_test.go api/internal/server/integration_test.go
git commit -m "feat(api): end a deleted code's open sessions at once"
```

---

### Task 5: Deleting brands and partners — the resold guard and the fan-out

**Files:**
- Modify: `api/internal/brand/service.go` (`DeleteBrand`)
- Create: `api/internal/brand/service_integration_test.go`
- Modify: `api/internal/partner/service.go` (`DeletePartner`), `api/internal/partner/handler.go` only if it maps errors itself
- Modify: `api/internal/server/routes.go` (partner service gets the signaller it already receives — confirm)
- Modify: `api/internal/server/integration_test.go`

**Interfaces:**
- Consumes: `DeleteOwnerCodesForBrand`, `ListPartnerBrandIDsByBrandID`, `ListPartnerBrandIDsByPartnerID`, `myerrors.ErrBrandResold`, `helpers.IsForeignKeyViolation`.
- Produces: `DELETE /brands/{id}` and `DELETE /partners/{id}` answer 409 `brand_resold` while another partner sells one of the brands; otherwise they also delete the owner's codes and revoke their sessions.

- [ ] **Step 1: Write the failing tests**

Append to `api/internal/server/integration_test.go`:

```go
// Review Focus 2: deleting Basso while Vetmais sells Ponto Alto deletes nothing.
func TestDeletePartner_RefusedWhileItsBrandIsResold(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createStandard(t, owner, pa.ID, map[string]any{"name": "Incrustada"})
	resale := e.createCode(t, owner, vetmais.ID, pa.ID, "4321")

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/partners/"+basso.ID, nil)
	if resp.StatusCode != http.StatusConflict || body.Code != "brand_resold" {
		t.Fatalf("expected 409 brand_resold, got %d %q", resp.StatusCode, body.Code)
	}
	for _, path := range []string{"/partners/" + basso.ID, "/brands/" + pa.ID, "/partner-brands/" + resale.ID, "/partner-brands/" + pa.CodeID} {
		if resp, _ := e.doJSON(t, owner, http.MethodGet, path, nil); resp.StatusCode != http.StatusOK {
			t.Errorf("%s did not survive the refused delete: %d", path, resp.StatusCode)
		}
	}
	if got := e.listStandardsForBrand(t, owner, pa.ID); len(got) != 1 {
		t.Errorf("standards after refused delete: got %d, want 1", len(got))
	}
}

func TestDeleteBrand_RefusedWhileResold_AllowedOnceOnlyTheOwnerSells(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	resale := e.createCode(t, owner, vetmais.ID, pa.ID, "4321")

	resp, body := e.doJSON(t, owner, http.MethodDelete, "/brands/"+pa.ID, nil)
	if resp.StatusCode != http.StatusConflict || body.Code != "brand_resold" {
		t.Fatalf("expected 409 brand_resold, got %d %q", resp.StatusCode, body.Code)
	}
	if resp, _ := e.doJSON(t, owner, http.MethodGet, "/partner-brands/"+pa.CodeID, nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("the owner's code was deleted by a refused brand delete: %d", resp.StatusCode)
	}

	e.doJSON(t, owner, http.MethodDelete, "/partner-brands/"+resale.ID, nil)
	resp, body = e.doJSON(t, owner, http.MethodDelete, "/brands/"+pa.ID, nil)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("deleting a brand only its owner sells: %d %s", resp.StatusCode, body.Error)
	}
	if resp, _ := e.doJSON(t, owner, http.MethodGet, "/partner-brands/"+pa.CodeID, nil); resp.StatusCode != http.StatusNotFound {
		t.Fatalf("the owner's code outlived its brand: %d", resp.StatusCode)
	}
}
```

Create `api/internal/brand/service_integration_test.go`:

```go
//go:build integration

package brand

import (
	"context"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type recordedSignals struct {
	revoked   []string
	refreshed []string
}

func (r *recordedSignals) Broadcast(sqlc.Event)               {}
func (r *recordedSignals) RevokeSessions(_ string, id string)  { r.revoked = append(r.revoked, id) }
func (r *recordedSignals) RefreshSessions(_ string, id string) { r.refreshed = append(r.refreshed, id) }
func (r *recordedSignals) RefreshAllSessions(string)           {}

// Basso owns Ponto Alto and holds a code for it; Vetmais resells it.
type brandFixture struct {
	pool         *pgxpool.Pool
	q            *sqlc.Queries
	img          *image.ImageService
	actorID      uuid.UUID
	brandID      uuid.UUID
	ownerCodeID  uuid.UUID
	resaleCodeID uuid.UUID
}

func setupBrand(t *testing.T) brandFixture {
	t.Helper()
	ctx := context.Background()
	pool := testutil.Setup(t)
	q := sqlc.New(pool)

	logo, err := q.CreateImage(ctx, sqlc.CreateImageParams{
		StorageKey: "logo.png", MimeType: "image/png", Width: 1, Height: 1, Hash: "hash",
	})
	if err != nil {
		t.Fatalf("creating logo image: %v", err)
	}
	name := "Admin"
	user, err := q.CreateUser(ctx, sqlc.CreateUserParams{Name: &name, Email: "admin@example.com", PasswordHash: "hash"})
	if err != nil {
		t.Fatalf("creating actor: %v", err)
	}
	basso, err := q.CreatePartner(ctx, sqlc.CreatePartnerParams{Name: "Basso", Slug: "basso", LogoImageID: logo.ID, IsActive: true})
	if err != nil {
		t.Fatalf("creating owner: %v", err)
	}
	vetmais, err := q.CreatePartner(ctx, sqlc.CreatePartnerParams{Name: "Vetmais", Slug: "vetmais", LogoImageID: logo.ID, IsActive: true})
	if err != nil {
		t.Fatalf("creating reseller: %v", err)
	}
	pa, err := q.CreateBrand(ctx, sqlc.CreateBrandParams{PartnerID: basso.ID, Name: "Ponto Alto", LogoImageID: logo.ID, LogoPlate: "light"})
	if err != nil {
		t.Fatalf("creating brand: %v", err)
	}
	ownerCode, err := q.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{PartnerID: basso.ID, BrandID: pa.ID, Code: "1111"})
	if err != nil {
		t.Fatalf("creating owner code: %v", err)
	}
	resaleCode, err := q.CreatePartnerBrand(ctx, sqlc.CreatePartnerBrandParams{PartnerID: vetmais.ID, BrandID: pa.ID, Code: "4321"})
	if err != nil {
		t.Fatalf("creating resale code: %v", err)
	}
	return brandFixture{
		pool: pool, q: q, img: image.NewImageService(q, testutil.NewMemoryStorage()),
		actorID: user.ID, brandID: pa.ID, ownerCodeID: ownerCode.ID, resaleCodeID: resaleCode.ID,
	}
}

func TestUpdateBrand_RefreshesEveryCodeSellingIt(t *testing.T) {
	f := setupBrand(t)
	rec := &recordedSignals{}
	svc := NewBrandService(f.pool, f.q, rec, f.img)
	name := "Renamed"
	if _, err := svc.UpdateBrand(context.Background(), f.actorID, f.brandID, BrandUpdateRequest{Name: &name}, nil); err != nil {
		t.Fatalf("updating: %v", err)
	}
	if len(rec.refreshed) != 2 {
		t.Fatalf("refreshed %v, want both codes", rec.refreshed)
	}
}

func TestDeleteBrand_RevokesTheOwnersCodes(t *testing.T) {
	f := setupBrand(t)
	if err := f.q.DeletePartnerBrand(context.Background(), f.resaleCodeID); err != nil {
		t.Fatalf("removing the resale code: %v", err)
	}
	rec := &recordedSignals{}
	svc := NewBrandService(f.pool, f.q, rec, f.img)
	if err := svc.DeleteBrand(context.Background(), f.actorID, f.brandID); err != nil {
		t.Fatalf("deleting: %v", err)
	}
	if len(rec.revoked) != 1 || rec.revoked[0] != f.ownerCodeID.String() {
		t.Fatalf("revoked %v, want the owner's code", rec.revoked)
	}
}
```

`testutil.MemoryStorage` satisfies `image.StorageProvider` (the server harness assigns it to `srv.storage`), so the service needs no nil-image branch for tests.

- [ ] **Step 2: Run them to verify they fail**

Integration block with `-run 'TestDeletePartner_Refused|TestDeleteBrand_|TestUpdateBrand_Refreshes' ./internal/brand/ ./internal/server/`.
Expected: `TestDeletePartner_RefusedWhileItsBrandIsResold` and `TestDeleteBrand_Refused...` FAIL with a 500 (an unmapped FK violation); `TestDeleteBrand_RevokesTheOwnersCodes` FAILS on `revoked []`; `TestUpdateBrand_Refreshes...` PASSES (Task 3). No SKIP.

- [ ] **Step 3: Implement**

`brand.DeleteBrand` inside its transaction, before `qtx.DeleteBrand`:

```go
	ownerCodeIDs, err := qtx.DeleteOwnerCodesForBrand(ctx, brandID)
	if err != nil {
		return fmt.Errorf("deleting the owner's codes: %w", err)
	}
	for _, id := range ownerCodeIDs {
		if err := qtx.DeleteRefreshTokensBySubject(ctx, sqlc.DeleteRefreshTokensBySubjectParams{
			SubjectID: id, SubjectType: genericauth.PartnerBrandSubjectType,
		}); err != nil {
			return fmt.Errorf("revoking the owner's sessions: %w", err)
		}
	}
	if err := qtx.DeleteBrand(ctx, brandID); err != nil {
		if helpers.IsForeignKeyViolation(err) {
			return myerrors.ErrBrandResold
		}
		return fmt.Errorf("deleting brand: %w", err)
	}
```

When `len(ownerCodeIDs) > 0`, also create a `partner_brand_deleted`/`partner_brands` event in the transaction so `admin/`'s code list resyncs, and broadcast it after the commit. After the commit, `RevokeSessions` each owner code id.

`partner.DeletePartner`: before `qtx.DeletePartner`, `codeIDs, err := qtx.ListPartnerBrandIDsByPartnerID(ctx, partner.ID)` and delete each one's refresh tokens as above; map `helpers.IsForeignKeyViolation` on `DeletePartner` to `myerrors.ErrBrandResold`; add `brand_deleted`/`brands` and `partner_brand_deleted`/`partner_brands` events next to `partner_deleted`; after the commit broadcast all three and `RevokeSessions` each code id. `PartnerService.e` is already a `*sse.EventService`, so `RevokeSessions` is available.

- [ ] **Step 4: Run them to verify they pass**

Same command — all PASS, zero SKIP; then the whole integration block over `./...` and `verify-api.sh`.

- [ ] **Step 5: Commit (if commits are on)**

```bash
git add api/internal/brand/service.go api/internal/brand/service_integration_test.go api/internal/partner/service.go api/internal/server/integration_test.go
git commit -m "feat(api): refuse to delete a brand another partner still sells"
```

---

### Task 6: A store never sees another store

**Files:**
- Modify: `api/internal/server/routes.go` (`GET /partners` becomes staff-only)
- Modify: `api/internal/partner/handler.go` (`GetPartnerByID`), `api/internal/partner/service.go`
- Modify: `api/internal/server/integration_test.go`

**Interfaces:**
- Consumes: `GetPartnerBrandSellerID`.
- Produces: brand sessions get 403 on `GET /partners` and 404 on `GET /partners/{id}` for any partner but their own seller.

- [ ] **Step 1: Write the failing tests**

```go
// Review Focus 4: the list is what leaked every store's name to every device.
func TestSecurity_BrandSessionCannotListPartners(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	p := e.createPartner(t, owner, "Acme", "acme")
	e.createBrand(t, owner, p.ID, "Acme Brand", "2468")
	client := e.loginBrand(t, "2468")

	resp, _ := e.doJSON(t, client, http.MethodGet, "/partners", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("brand session listing partners: got %d, want 403", resp.StatusCode)
	}
}

func TestSecurity_BrandSessionReadsOnlyItsOwnSeller(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	basso := e.createPartner(t, owner, "Basso", "basso")
	vetmais := e.createPartner(t, owner, "Vetmais", "vetmais")
	other := e.createPartner(t, owner, "Casa da Roça", "casa-da-roca")
	pa := e.createBrand(t, owner, basso.ID, "Ponto Alto", "1111")
	e.createCode(t, owner, vetmais.ID, pa.ID, "4321")
	client := e.loginBrand(t, "4321")

	if resp, _ := e.doJSON(t, client, http.MethodGet, "/partners/"+vetmais.ID, nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("own seller: got %d, want 200", resp.StatusCode)
	}
	for _, id := range []string{basso.ID, other.ID} {
		if resp, _ := e.doJSON(t, client, http.MethodGet, "/partners/"+id, nil); resp.StatusCode != http.StatusNotFound {
			t.Errorf("partner %s visible to a store: got %d, want 404", id, resp.StatusCode)
		}
	}
	if resp, _ := e.doJSON(t, owner, http.MethodGet, "/partners/"+other.ID, nil); resp.StatusCode != http.StatusOK {
		t.Fatalf("staff lost access: %d", resp.StatusCode)
	}
}
```

- [ ] **Step 2: Run them to verify they fail**

Integration block with `-run 'TestSecurity_BrandSession' ./internal/server/` — Expected: both FAIL with `got 200`.

- [ ] **Step 3: Implement**

`routes.go`: `handle("GET    "+api+"/partners", staffOnly(partnerHandler.ListPartners))`.

`partner/service.go`:

```go
// A brand session may read only the partner its code sells as.
func (s *PartnerService) IsVisibleToBrandSession(ctx context.Context, partnerBrandID, partnerID uuid.UUID) (bool, error) {
	sellerID, err := s.q.GetPartnerBrandSellerID(ctx, partnerBrandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, fmt.Errorf("getting session seller: %w", err)
	}
	return sellerID == partnerID, nil
}
```

`partner/handler.go` `GetPartnerByID`, after parsing `partnerID`:

```go
	if claims, err := genericauth.GetClaimsFromContext(r.Context()); err == nil && claims.SubjectType == genericauth.PartnerBrandSubjectType {
		subjectID, err := uuid.Parse(claims.SubjectID)
		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrInvalidTokenClaims)
			return
		}
		visible, err := h.s.IsVisibleToBrandSession(r.Context(), subjectID, partnerID)
		if err != nil {
			helpers.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		// 404, not 403: a store must not learn which ids are other stores.
		if !visible {
			helpers.WriteError(w, http.StatusNotFound, myerrors.ErrPartnerNotFound)
			return
		}
	}
```

- [ ] **Step 4: Run them to verify they pass**

Same command, then the full integration block and `verify-api.sh`.

- [ ] **Step 5: Commit (if commits are on)**

```bash
git add api/internal/server/routes.go api/internal/partner/handler.go api/internal/partner/service.go api/internal/server/integration_test.go
git commit -m "fix(api): stop brand sessions from reading other partners"
```

- [ ] **Step 6: Checkpoint review (API contract).** admin/ and app/ build on what Tasks 1–6 produced, so review it before they start. Launch a fresh `general-purpose` agent with `model: "opus"`. Give it the spec path, this plan's path (Phase 1 and Review Focus) and `git diff $(git log --format=%H -1 --grep='add the reseller design and its implementation plan')..HEAD -- api/`. Ask it to check that the migration, the wire shapes, the routes, the error codes and the revocation behaviour match the spec. It should also check that no brand-session path leaks another partner, and report findings ranked by severity, without editing. Fix the confirmed findings, rerun `verify-api.sh` and the integration block, then start Task 7.

---

## Phase 2 — admin/

### Task 7: Data layer — two entities, two stores

**Files:**
- Create: `admin/src/features/partners/types/brands.ts`; Rewrite: `admin/src/features/partners/types/partnerBrands.ts`; Modify: `types/index.ts`, `types/partners.ts` (metadata `codesCount`)
- Create: `admin/src/features/partners/api/brands.ts`; Rewrite: `api/partnerBrands.ts`; Modify: `api/index.ts`
- Create: `admin/src/features/partners/storage/brandsStorage.ts`; Modify: `storage/partnerBrandsStorage.ts` (type only), `storage/index.ts`
- Modify: `admin/src/features/partners/repository.ts`, `context/PartnersContext.ts`, `context/PartnersProvider.tsx`
- Modify: `admin/src/lib/db/index.ts` (`DB_VERSION` 4), `admin/src/lib/api/helpers.ts` (`ApiError.code`)
- Modify: `admin/src/features/events/types/entities.ts`
- Modify: `admin/src/features/standards/types/standards.ts` and its readers (`partner_brand_id` → `brand_id`), `admin/src/features/standards/api/standards.ts` (routes)
- Create: `admin/src/lib/db/index.test.ts`, `admin/src/lib/api/helpers.test.ts` (neither exists yet)
- Modify: every test that mocks `@/features/partners/api` — `auth/components/{ProfilePage,SignIn}.test.tsx`, `cultivars/components/CultivarsTable.test.tsx`, `users/components/UsersTable.test.tsx`, `standards/components/StandardsPage.test.tsx`, `partners/components/PartnersGrid.test.tsx` — and the standards tests that build brand fixtures: `standards/components/{PmsGrid,RenameStandardDialog,StandardDialog,StandardsSection}.test.tsx`

**Interfaces:**
- Produces:
  - `interface Brand { id; partner_id; name; logo_image_id; logo_image?; logo_plate?; can_sell_brs; is_default_brs_brand; codes_count; created_at; updated_at }`
  - `interface PartnerBrand { id; partner_id; brand_id; code; active_sessions; created_at; updated_at }`, `CreatePartnerBrandRequest { partner_id; brand_id; code }`, `UpdatePartnerBrandRequest { brand_id?; code?; revoke_sessions? }`; `LoginAnalyticsBreakdown` unchanged.
  - `CreateBrandRequest { name; logo: File; logo_plate?; can_sell_brs?; is_default_brs_brand? }`, `UpdateBrandRequest { partner_id?; name?; logo?; logo_plate?; can_sell_brs?; is_default_brs_brand? }`
  - API: `getAllBrands()`, `getBrandByID(id)`, `createBrand(partnerId, data)`, `updateBrand(id, data)`, `deleteBrand(id)`, `getDefaultBrsBrandInfo()`; `getAllPartnerBrands()`, `createPartnerBrand(data)`, `updatePartnerBrand(id, data)`, `deletePartnerBrand(id)`, `suggestPartnerBrandCode()`, `getPartnerBrandLoginAnalytics(id)`.
  - Context: `allBrands: Brand[]`, `isBrandsLoading`, `createBrand(partnerId, data)`, `updateBrand(id, data)`, `removeBrand(id)`, `refetchBrands()`, `allCodes: PartnerBrand[]`, `isCodesLoading`, `createCode(data)`, `updateCode(id, data)`, `removeCode(id)`, `refetchCodes()`, `suggestCode()`, `getDefaultBrsBrandInfo()`.
  - `ApiError.code?: string`.
  - `SSE_ENTITIES.brands = ["brands"]`, `SSE_ENTITIES.partnerBrands = ["partner_brands"]`.

- [ ] **Step 1: Write the failing tests**

`admin/src/lib/api/helpers.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { ApiError, parseResponse } from './helpers'

describe('parseResponse', () => {
    it('carries the error code a client branches on', async () => {
        const res = new Response(JSON.stringify({ status: 409, error: 'prose', code: 'brand_resold' }), { status: 409 })
        const err = await parseResponse(res, 'fallback').catch((e) => e)
        expect(err).toBeInstanceOf(ApiError)
        expect(err.code).toBe('brand_resold')
        expect(err.status).toBe(409)
    })
})
```

`admin/src/lib/db/index.test.ts` (`admin/src/test/setup.ts` already loads `fake-indexeddb/auto`):

```ts
import { describe, expect, it } from 'vitest'
import { openDB } from './index'

describe('openDB', () => {
    it('has a store for products and one for codes', async () => {
        const db = await openDB()
        expect([...db.objectStoreNames]).toEqual(expect.arrayContaining(['brands', 'partner_brands']))
    })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd admin && npx vitest run src/lib/api/helpers.test.ts src/lib/db/index.test.ts`
Expected: FAIL — `expected undefined to be 'brand_resold'` and a missing `brands` store.

- [ ] **Step 3: Implement**

`lib/api/helpers.ts`:

```ts
export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
```

and in `parseResponse`: `throw new ApiError(body?.error ?? errorMsg, res.status, body?.code);`.

`lib/db/index.ts`: `DB_VERSION = 4`, and in `onupgradeneeded`:

```ts
      // Before v4 this store held products; it now holds codes, a different shape.
      if (e.oldVersion < 4 && db.objectStoreNames.contains("partner_brands")) {
        db.deleteObjectStore("partner_brands");
      }
      if (!db.objectStoreNames.contains("partner_brands")) {
        db.createObjectStore("partner_brands", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("brands")) {
        db.createObjectStore("brands", { keyPath: "id" });
      }
```

(`e` is the `IDBVersionChangeEvent`; type the handler parameter as such.)

`types/brands.ts`:

```ts
import type { ImageSummary } from "@/features/images";
import type { LogoPlate } from "@/utils/logoPlate";

export interface Brand {
    id: string;
    partner_id: string; // the owner
    name: string;
    logo_image_id: string;
    logo_image?: ImageSummary;
    logo_plate?: LogoPlate;
    can_sell_brs: boolean;
    is_default_brs_brand: boolean;
    codes_count: number;
    created_at: string;
    updated_at: string;
}

export interface CreateBrandRequest {
    name: string;
    logo: File;
    logo_plate?: LogoPlate;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

export interface UpdateBrandRequest {
    partner_id?: string;
    name?: string;
    logo?: File;
    logo_plate?: LogoPlate;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

// Whichever brand currently holds is_default_brs_brand.
export interface DefaultBrsBrandInfo {
    id: string;
    name: string;
}
```

`types/partnerBrands.ts`:

```ts
// A partner selling a brand, and the four-digit code that proves it.
export interface PartnerBrand {
    id: string;
    partner_id: string; // the seller
    brand_id: string;
    code: string;
    // Unexpired sessions, sent by the list endpoint; a code fetched alone reports its own.
    active_sessions: number;
    created_at: string;
    updated_at: string;
}

export interface CreatePartnerBrandRequest {
    partner_id: string;
    brand_id: string;
    code: string;
}

export interface UpdatePartnerBrandRequest {
    brand_id?: string;
    code?: string;
    // Read only when the code actually changes. Omitted means revoke.
    revoke_sessions?: boolean;
}

export interface LoginAnalyticsBreakdown {
    browser: string;
    os: string;
    device_type: string;
    geo_country: string;
    geo_state: string;
    geo_city: string;
    event_count: number;
}
```

`api/brands.ts` — the old `partnerBrands.ts` product half, re-pointed:

```ts
import { API_BASE, ApiError } from "@/lib/api";
import { fetchWithRefresh, fetchMultipartWithRefresh } from "@/features/auth";
import type { Brand, CreateBrandRequest, UpdateBrandRequest, DefaultBrsBrandInfo } from "@/features/partners";

const PARTNERS_ENDPOINT = `${API_BASE}/partners`;
const BRANDS_ENDPOINT = `${API_BASE}/brands`;

export async function getAllBrands(): Promise<Brand[]> {
  return fetchWithRefresh<Brand[]>(BRANDS_ENDPOINT, "GET");
}

export async function getBrandByID(id: string): Promise<Brand> {
  return fetchWithRefresh<Brand>(`${BRANDS_ENDPOINT}/${id}`, "GET");
}

export function toBrandFormData(data: CreateBrandRequest | UpdateBrandRequest): FormData {
  const form = new FormData();
  if ("partner_id" in data && data.partner_id !== undefined) form.set("partner_id", data.partner_id);
  if (data.name !== undefined) form.set("name", data.name);
  if (data.logo) form.set("logo", data.logo);
  if (data.logo_plate !== undefined) form.set("logo_plate", data.logo_plate);
  if (data.can_sell_brs !== undefined) form.set("can_sell_brs", String(data.can_sell_brs));
  if (data.is_default_brs_brand !== undefined) form.set("is_default_brs_brand", String(data.is_default_brs_brand));
  return form;
}

export async function createBrand(partnerId: string, data: CreateBrandRequest): Promise<Brand> {
  return fetchMultipartWithRefresh<Brand>(`${PARTNERS_ENDPOINT}/${partnerId}/brands`, "POST", toBrandFormData(data));
}

export async function updateBrand(id: string, data: UpdateBrandRequest): Promise<Brand> {
  return fetchMultipartWithRefresh<Brand>(`${BRANDS_ENDPOINT}/${id}`, "PATCH", toBrandFormData(data));
}

export async function deleteBrand(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${BRANDS_ENDPOINT}/${id}`, "DELETE");
}

// null when no brand holds the default (the backend 404s then).
export async function getDefaultBrsBrandInfo(): Promise<DefaultBrsBrandInfo | null> {
  try {
    return await fetchWithRefresh<DefaultBrsBrandInfo>(`${BRANDS_ENDPOINT}/default-brs-brand`, "GET");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}
```

`api/partnerBrands.ts`:

```ts
import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type {
  PartnerBrand,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
  LoginAnalyticsBreakdown,
} from "@/features/partners";

const ENDPOINT = `${API_BASE}/partner-brands`;

export async function getAllPartnerBrands(): Promise<PartnerBrand[]> {
  return fetchWithRefresh<PartnerBrand[]>(ENDPOINT, "GET");
}

export async function createPartnerBrand(data: CreatePartnerBrandRequest): Promise<PartnerBrand> {
  return fetchWithRefresh<PartnerBrand>(ENDPOINT, "POST", data);
}

export async function updatePartnerBrand(id: string, data: UpdatePartnerBrandRequest): Promise<PartnerBrand> {
  return fetchWithRefresh<PartnerBrand>(`${ENDPOINT}/${id}`, "PATCH", data);
}

export async function deletePartnerBrand(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${ENDPOINT}/${id}`, "DELETE");
}

export async function suggestPartnerBrandCode(): Promise<string> {
  const json = await fetchWithRefresh<{ code: string }>(`${ENDPOINT}/code/suggest`, "GET");
  return json.code;
}

export async function getPartnerBrandLoginAnalytics(id: string): Promise<LoginAnalyticsBreakdown[]> {
  return fetchWithRefresh<LoginAnalyticsBreakdown[]>(`${ENDPOINT}/${id}/login-analytics`, "GET");
}
```

`storage/brandsStorage.ts`: copy `partnerBrandsStorage.ts` with `STORE = "brands"`, type `Brand`, and functions `cacheBrand`, `listCachedBrands`, `deleteCachedBrandByID`, `replaceCachedBrands` (keep the one-transaction clear-and-write and its comment). `partnerBrandsStorage.ts` keeps its functions; only the record type is now the code `PartnerBrand`.

`repository.ts`: the brand functions become `createBrand`, `updateBrand`, `deleteBrand`, `getCachedAllBrands` (`brandCache` = `brandsStorage`), `syncAllBrandsWithServer` (calls `api.getAllBrands`, `replaceCachedBrands`); add `getCachedAllCodes`, `createCode`, `updateCode`, `deleteCode`, `syncAllCodesWithServer` on `partnerBrandsStorage` and the codes API; `suggestCode` → `api.suggestPartnerBrandCode`.

Tests: `PartnersProvider` now calls `getAllBrands` at boot, so every `vi.mock('@/features/partners/api', …)` factory listed under **Files** gains `getAllBrands: vi.fn().mockResolvedValue([])`, `getBrandByID`, `createBrand`, `updateBrand`, `deleteBrand` and `getPartnerBrandLoginAnalytics` as `vi.fn()`, keeping `getAllPartnerBrands` (now the codes list, resolving `[]`). In the standards tests, a fixture that stood for a product becomes a `Brand` (`codes_count: 0`, no `code`, no `active_sessions`), and `partner_brand_id` becomes `brand_id`. `BrandsGrid.test.tsx`, `PartnerBrandFormDialog.test.tsx` and `BrandAnalyticsDialog.test.tsx` are rewritten by Tasks 8 and 9; leave them red here.

`PartnersContext.ts` / `PartnersProvider.tsx`: mirror the brands state for codes (`allCodes`, `isCodesLoading`, `runCodesSync`, boot reads both caches and runs both syncs), with

```ts
  useEntitySync(SSE_ENTITIES.brands, () => {
    void runBrandsSync();
  });

  useEntitySync(SSE_ENTITIES.partnerBrands, () => {
    void runCodesSync();
  });
```

and — since a brand's `codes_count` moves when a code is created or deleted — `createCode`, `removeCode` and `updateCode` each finish with `void runBrandsSync()`.

`features/events/types/entities.ts`: add `brands: ["brands"],` above `partnerBrands`.

Standards: in `features/standards/types/standards.ts` rename both `partner_brand_id` fields to `brand_id`; in `StandardsPage.tsx:134` read `standard.brand_id`; in `features/standards/api/standards.ts` the routes become `${API_BASE}/brands/${brandId}/standards` and `${API_BASE}/brands/standards`. `types/partners.ts`: `metadata` gains `codesCount?: number`.

- [ ] **Step 4: Run them to verify they pass**

Run: `cd admin && npx vitest run src/lib/api/helpers.test.ts src/lib/db/index.test.ts` — PASS. Then `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json` — expect errors only in `BrandsGrid.tsx`, `PartnerBrandFormDialog.tsx`, `BrandAnalyticsDialog.tsx`, `PartnersGrid.tsx` and their tests: the components Tasks 8–10 rewrite. Fix any other file now. Then `npx vitest run`: the only failures are in `BrandsGrid.test.tsx`, `PartnerBrandFormDialog.test.tsx` and `BrandAnalyticsDialog.test.tsx`.

- [ ] **Step 5: Commit (if commits are on)**

Stage exactly the files in **Files** and commit: `feat(admin): load brands and codes as separate entities`.

---

### Task 8: Marcas — products without codes

**Files:**
- Move: `admin/src/features/partners/components/PartnerBrandFormDialog.tsx` → `BrandFormDialog.tsx` (and its test) with `git mv`
- Modify: `admin/src/features/partners/components/BrandsGrid.tsx`, `BrandsGrid.test.tsx`, `components/index.ts`
- Modify: `admin/src/i18n/translations/{pt,en,es}.ts`
- Modify: `admin/scripts/migrated-files.json` (its `PartnerBrandFormDialog.tsx` entry becomes `BrandFormDialog.tsx`; `check:tokens` reads this list)

**Interfaces:**
- Consumes: Task 7's context and types.
- Produces: `BrandFormDialog` props `{ open, brand?: Brand | null, partners, defaultPartnerId?, onClose, onChange, onSubmit: (data: BrandSubmitData) => Promise<void>, onGetDefaultBrsBrandInfo }`; `BrandSubmitData { partner_id; name; logo?; logo_plate?; can_sell_brs?; is_default_brs_brand? }`.

- [ ] **Step 1: Write the failing tests**

`git mv` both files first (`PartnerBrandFormDialog.tsx` → `BrandFormDialog.tsx`, `PartnerBrandFormDialog.test.tsx` → `BrandFormDialog.test.tsx`), then change the test file:
- `BRAND` becomes a `Brand`: drop `code` and `active_sessions`, add `codes_count: 0`.
- `setup()` renders `<BrandFormDialog>` and drops the `onSuggestCode` prop.
- The `describe` names say `BrandFormDialog`.
- Add:

```tsx
describe('BrandFormDialog fields', () => {
    it('has no code field: codes live on Códigos', async () => {
        setup()
        await waitFor(() => expect(screen.getByLabelText(/nome/i)).toBeInTheDocument())
        expect(screen.queryByPlaceholderText('0000')).toBeNull()
    })

    // A brand can change hands; every code that sells it stays as it is.
    it('lets staff move an existing brand to another owner', async () => {
        stubImageURL()
        const { onSubmit, user } = setup({
            brand: BRAND,
            partners: [PARTNER, { ...PARTNER, id: '66666666-6666-4666-8666-666666666666', name: 'Basso', slug: 'basso' }],
        })
        const selects = document.querySelectorAll('select')
        const ownerSelect = selects[selects.length - 1] as HTMLSelectElement
        await waitFor(() => expect(ownerSelect).not.toBeDisabled())
        fireEvent.change(ownerSelect, { target: { value: '66666666-6666-4666-8666-666666666666' } })
        await user.click(screen.getByRole('button', { name: /salvar/i }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ partner_id: '66666666-6666-4666-8666-666666666666' })),
        )
    })
})
```

(import `fireEvent` from `@/test/utils` alongside the rest; `AppSelect` renders a native `<select>`, which is how `BrandsGrid.test.tsx` already drives it.)

In `BrandsGrid.test.tsx`, move to the new API surface:
- The hoisted mocks become `getAllBrandsMock`, `createBrandMock`, `updateBrandMock`, `deleteBrandMock` and `getAllPartnerBrandsMock` (codes now). The `vi.mock('@/features/partners/api', …)` factory lists `getPartners`, `getPartnerByID`, `createPartner`, `updatePartner`, `deletePartner`, `getAllBrands`, `getBrandByID`, `createBrand`, `updateBrand`, `deleteBrand`, `getDefaultBrsBrandInfo` (resolving `null`), `getAllPartnerBrands`, `createPartnerBrand`, `updatePartnerBrand`, `deletePartnerBrand`, `suggestPartnerBrandCode` (resolving `'0000'`) and `getPartnerBrandLoginAnalytics`.
- `brand()` returns a `Brand` (no `code`, no `active_sessions`, `codes_count: 0`). Add a `code()` fixture:

```tsx
function code(overrides: Partial<PartnerBrand> = {}): PartnerBrand {
    return {
        id: 'code-1',
        partner_id: 'partner-1',
        brand_id: 'brand-1',
        code: '1111',
        active_sessions: 0,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    }
}
```

- `let serverCodes: PartnerBrand[] = []`, reset in `beforeEach`, with `getAllBrandsMock.mockImplementation(async () => serverBrands)` and `getAllPartnerBrandsMock.mockImplementation(async () => serverCodes)`.
- Delete `shows the active-session count for each brand` and the two code-rotation tests; Task 9 rewrites them against Códigos. The logo-preview tests stay, under `describe('Brand logo preview', …)`.
- In the create → update → delete cycle, drop the code input step, swap the three mocks for `createBrandMock`/`updateBrandMock`/`deleteBrandMock`, and after the create assertion add `expect(createBrandMock.mock.calls[0][1]).not.toHaveProperty('code')`.

Then add (import `ApiError` from `@/lib/api`):

```tsx
describe('Brands and their codes', () => {
    it('shows how many codes sell each brand', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [
            brand({ id: 'brand-1', name: 'Ponto Alto', codes_count: 3 }),
            brand({ id: 'brand-2', name: 'Nova Safra', codes_count: 1 }),
        ]
        await loginAndGoToBrands()
        await screen.findByText('Ponto Alto')
        expect(screen.getByText('3 códigos')).toBeInTheDocument()
        // Singular, not "1 códigos".
        expect(screen.getByText('1 código')).toBeInTheDocument()
    })

    it('names how many of the owner’s codes a delete takes with it', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Ponto Alto', codes_count: 3 })]
        serverCodes = [
            code({ id: 'c1', partner_id: 'partner-1', code: '1111' }),
            code({ id: 'c2', partner_id: 'partner-1', code: '2222' }),
            code({ id: 'c3', partner_id: 'partner-2', code: '4321' }),
        ]
        const { testUser } = await loginAndGoToBrands()
        await screen.findByText('Ponto Alto')
        await pickCardAction(testUser, 'Excluir marca')
        expect(await screen.findByText(/códigos do próprio dono \(2\)/)).toBeInTheDocument()
    })

    it('explains a refused delete by its code, not its message', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ name: 'Ponto Alto' })]
        deleteBrandMock.mockRejectedValue(new ApiError('prose the client must not read', 409, 'brand_resold'))
        const { testUser } = await loginAndGoToBrands()
        await screen.findByText('Ponto Alto')
        await pickCardAction(testUser, 'Excluir marca')
        await testUser.click(await screen.findByRole('button', { name: 'Confirmar' }))
        expect(
            await screen.findByText('Outro parceiro ainda vende esta marca. Exclua os códigos dele em Códigos primeiro.'),
        ).toBeInTheDocument()
    })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd admin && npx vitest run src/features/partners/components/BrandFormDialog.test.tsx src/features/partners/components/BrandsGrid.test.tsx` — Expected: FAIL. The dialog test fails to import `BrandFormDialog`; the grid tests fail on the missing `3 códigos`, the missing count in the dialog and the missing toast description. Task 7 already left this file red against the old components; what matters is that each new case fails on its own assertion once Step 3's renames compile.

- [ ] **Step 3: Implement**

`BrandFormDialog.tsx`: rename the component and types (`PartnerBrandSubmitData` → `BrandSubmitData`, `brand?: Brand | null`); delete `BrandFormData.code`, `onSuggestCode`, `isSuggestingCode`, `codeError`, `handleSuggestCode`, `handleCodeChange`, `revokeOnCodeChange`, `codeIsChanging`, the code `HStack` and the revoke `Field.Root`, and the `MdRefresh`/`IconButton`/`Checkbox` imports they used; the suggest call was the only thing create mode waited on, so delete `isInitializing` and unwrap every `<Skeleton loading={isInitializing}>` (and the `Skeleton` import); remove `disabled={isEdit}` from the partner `AppSelect`; `isValid` drops `form.code.length === 4`; submit sends `partner_id: partnerId` always (the API ignores an unchanged one). Keep all i18n keys under `partnersBrandFormDialog` except the code/revoke ones, which move to Task 9's `codeFormDialog`.

`BrandsGrid.tsx`: types become `Brand`/`BrandSubmitData`; drop `suggestBrandCode`, the analytics state, action and `<BrandAnalyticsDialog>`; the search matches name and partner only; replace the mono code `Text` and the sessions `HStack` with:

```tsx
<Text textStyle="label" color="muted" lineClamp={1}>
    {brand.codes_count === 1
        ? t('brands.codesCountOne')
        : t('brands.codesCount', { count: brand.codes_count })}
</Text>
```

add a card action `{ key: 'codes', label: t('brands.codesAria'), icon: <MdKey />, onSelect: () => navigate(\`/codes?brand=${brand.id}\`) }` before edit; create calls `createBrand(data.partner_id, { ...data, logo: data.logo })`, update calls `updateBrand(editingBrand.id, data)`; the delete catch reads the code:

```tsx
} catch (err) {
    setDeletingBrand(null);
    toaster.create({
        title: t('partnersBrandsDialog.removeErrorToast'),
        description: err instanceof ApiError && err.code === 'brand_resold'
            ? t('brands.resoldError')
            : undefined,
        type: "error",
        duration: 6000,
        closable: true,
    });
}
```

The delete dialog names what goes with the brand. Count the owner's own codes from the context's `allCodes`, since `codes_count` also counts resellers' codes (whose presence makes the API refuse the delete anyway):

```tsx
const ownerCodes = deletingBrand
    ? allCodes.filter((c) => c.brand_id === deletingBrand.id && c.partner_id === deletingBrand.partner_id).length
    : 0;
```

and the dialog body is `t('brands.deleteDialogBody', { count: ownerCodes })`.

i18n, all three files (`pt` shown):

```ts
  brands: {
    // keep the existing keys except activeSessions/activeSessionsOne, which move to codes
    codesCount: '{{count}} códigos',
    codesCountOne: '1 código',
    codesAria: 'Ver códigos',
    resoldError: 'Outro parceiro ainda vende esta marca. Exclua os códigos dele em Códigos primeiro.',
    deleteDialogBody: 'Os padrões desta marca e os códigos do próprio dono ({{count}}) saem junto, e quem usa esses códigos perde o acesso na hora. Não dá para desfazer.',
  },
```

`en`: `codesCount: '{{count}} codes'`, `codesCountOne: '1 code'`, `codesAria: 'View codes'`, `resoldError: 'Another partner still sells this brand. Delete their codes under Codes first.'`, `deleteDialogBody: "This brand's standards and its owner's own codes ({{count}}) go with it, and anyone using those codes loses access at once. This cannot be undone."`.
`es`: `codesCount: '{{count}} códigos'`, `codesCountOne: '1 código'`, `codesAria: 'Ver códigos'`, `resoldError: 'Otro socio todavía vende esta marca. Elimine primero sus códigos en Códigos.'`, `deleteDialogBody: 'Los estándares de esta marca y los códigos del propio dueño ({{count}}) se van con ella, y quien use esos códigos pierde el acceso al instante. No se puede deshacer.'`.


- [ ] **Step 4: Run them to verify they pass**

Same vitest command — PASS. Then `scripts/verify-frontend.sh admin` from `.claude/skills/run-sator/`.

- [ ] **Step 5: Commit (if commits are on)**

`refactor(admin): drop codes from the brand page and form`, staging exactly the task's files (`git add` both sides of the `git mv`).

---

### Task 9: Códigos — the new page

**Files:**
- Create: `admin/src/features/partners/components/CodesGrid.tsx`, `CodesGrid.test.tsx`, `CodeFormDialog.tsx`, `CodeFormDialog.test.tsx`
- Move: `BrandAnalyticsDialog.tsx` → `CodeAnalyticsDialog.tsx` (and test) with `git mv`
- Modify: `admin/src/features/partners/components/index.ts`, `admin/src/App.tsx`, `admin/src/constants/navigation.ts`, `admin/src/i18n/translations/{pt,en,es}.ts`
- Modify: `admin/scripts/migrated-files.json` (rename the `BrandAnalyticsDialog.tsx` entry to `CodeAnalyticsDialog.tsx`; add `CodesGrid.tsx` and `CodeFormDialog.tsx` beside `BrandsGrid.tsx`)

**Interfaces:**
- Consumes: Task 7's `allCodes`, `allBrands`, `partners`, `createCode`, `updateCode`, `removeCode`, `suggestCode`, `refetchCodes`; `getPartnerBrandLoginAnalytics`.
- Produces: route `/codes` (query `?partner=` and `?brand=`), nav item `nav.codes`, `CodeAnalyticsDialog` props `{ code: PartnerBrand | null; title: string; onClose }`.

- [ ] **Step 1: Write the failing tests**

`CodeFormDialog.test.tsx` — a standalone dialog test in the shape of `BrandFormDialog.test.tsx`:

```tsx
import { describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent, waitFor, fireEvent } from '@/test/utils'
import { CodeFormDialog } from './CodeFormDialog'
import type { Brand, PartnerBrand, PartnerResponse } from '@/features/partners'

const partners = [
    { id: 'p-vet', name: 'Vetmais', slug: 'vetmais', logo_image_id: '', is_active: true, created_at: '', updated_at: '' },
    { id: 'p-bas', name: 'Basso', slug: 'basso', logo_image_id: '', is_active: true, created_at: '', updated_at: '' },
] as PartnerResponse[]
const brands = [
    { id: 'b-pa', partner_id: 'p-bas', name: 'Ponto Alto' },
    { id: 'b-ns', partner_id: 'p-bas', name: 'Nova Safra' },
] as Brand[]
const existing: PartnerBrand = {
    id: 'c1', partner_id: 'p-vet', brand_id: 'b-pa', code: '4321', active_sessions: 2, created_at: '', updated_at: '',
}

function setup(props: Partial<React.ComponentProps<typeof CodeFormDialog>> = {}) {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
        <CodeFormDialog open code={null} partners={partners} brands={brands} onClose={vi.fn()}
            onSubmit={onSubmit} onSuggestCode={vi.fn().mockResolvedValue('5678')} {...props} />,
    )
    // The partner select comes first in the dialog, the brand select second.
    const selects = () => {
        const all = document.querySelectorAll('[role="dialog"] select')
        return { partner: all[0] as HTMLSelectElement, brand: all[1] as HTMLSelectElement }
    }
    return { onSubmit, selects, user: userEvent.setup() }
}

describe('CodeFormDialog', () => {
    it('suggests a code when creating', async () => {
        setup()
        expect(await screen.findByDisplayValue('5678')).toBeInTheDocument()
    })

    // A code given to the wrong store is deleted, so sessions never move between stores.
    it('never lets an existing code change seller', async () => {
        const { selects } = setup({ code: existing })
        await screen.findByDisplayValue('4321')
        expect(selects().partner).toBeDisabled()
        expect(selects().brand).not.toBeDisabled()
    })

    it('asks about open sessions only when the code itself changes, and defaults to revoking', async () => {
        const { onSubmit, user } = setup({ code: existing })
        const input = await screen.findByDisplayValue('4321')
        expect(screen.queryByText('Encerrar as sessões abertas deste código')).toBeNull()

        fireEvent.change(input, { target: { value: '9999' } })
        expect(await screen.findByText('Encerrar as sessões abertas deste código')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Salvar' }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ code: '9999', revoke_sessions: true })),
        )
    })

    it('lets an admin fix a typo without signing anyone out', async () => {
        const { onSubmit, user } = setup({ code: existing })
        fireEvent.change(await screen.findByDisplayValue('4321'), { target: { value: '9999' } })
        await user.click(await screen.findByText('Encerrar as sessões abertas deste código'))
        await user.click(screen.getByRole('button', { name: 'Salvar' }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ code: '9999', revoke_sessions: false })),
        )
    })

    it('moves a code to another brand without asking about sessions', async () => {
        const { onSubmit, selects, user } = setup({ code: existing })
        await screen.findByDisplayValue('4321')
        fireEvent.change(selects().brand, { target: { value: 'b-ns' } })
        await user.click(screen.getByRole('button', { name: 'Salvar' }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith({ partner_id: 'p-vet', brand_id: 'b-ns', code: '4321' }),
        )
    })
})
```

`CodesGrid.test.tsx` — a flow test in the shape of `BrandsGrid.test.tsx`: copy its imports (plus `ApiError` from `@/lib/api`), its hoisted mocks, its `vi.mock` factories (as Task 8 left them), `authUser()`, `partner()`, `brand()`, `code()`, the `server*` arrays and `beforeEach`, and `pickCardAction`; replace `loginAndGoToBrands` with:

```tsx
async function loginAndGoToCodes() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())

    const { container } = await loginAs('owner@example.com', 'password')
    const testUser = userEvent.setup()
    const codesLink = await waitFor(() => {
        const el = document.querySelector('a[href="/codes"]')
        if (!el) throw new Error('codes nav link not mounted yet')
        return el as HTMLAnchorElement
    })
    fireEvent.click(codesLink)
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Códigos')).toBeInTheDocument(),
    )
    return { container, testUser }
}
```

Then:

```tsx
describe('CodesGrid', () => {
    function seed() {
        serverPartners = [
            partner({ id: 'p-bas', name: 'Basso', slug: 'basso' }),
            partner({ id: 'p-vet', name: 'Vetmais', slug: 'vetmais' }),
        ]
        serverBrands = [
            brand({ id: 'b-pa', partner_id: 'p-bas', name: 'Ponto Alto' }),
            brand({ id: 'b-ns', partner_id: 'p-bas', name: 'Nova Safra' }),
        ]
        serverCodes = [
            code({ id: 'c1', partner_id: 'p-bas', brand_id: 'b-pa', code: '1111', active_sessions: 3 }),
            code({ id: 'c2', partner_id: 'p-vet', brand_id: 'b-pa', code: '4321', active_sessions: 1 }),
            code({ id: 'c3', partner_id: 'p-bas', brand_id: 'b-ns', code: '2222', active_sessions: 0 }),
        ]
    }

    it('lists one card per code with its seller, brand, code and sessions', async () => {
        acceptLegalTerms()
        seed()
        await loginAndGoToCodes()
        // Scoped to the card: the filter selects carry the same names as options.
        const card = (await screen.findByText('4321')).closest('[data-testid="code-card"]') as HTMLElement
        expect(within(card).getByText('Vetmais')).toBeInTheDocument()
        expect(within(card).getByText('Ponto Alto')).toBeInTheDocument()
        expect(within(card).getByText('1 sessão ativa')).toBeInTheDocument()
        expect(screen.getAllByTestId('code-card')).toHaveLength(3)
    })

    it('narrows to one brand from the brand filter', async () => {
        acceptLegalTerms()
        seed()
        const { container } = await loginAndGoToCodes()
        await screen.findByText('2222')
        // The page's filters, in order: partner, then brand.
        const brandFilter = container.querySelectorAll('select')[1] as HTMLSelectElement
        fireEvent.change(brandFilter, { target: { value: 'b-ns' } })
        await waitFor(() => expect(screen.queryByText('4321')).not.toBeInTheDocument())
        expect(screen.getByText('2222')).toBeInTheDocument()
    })

    it('warns that deleting ends every device at once', async () => {
        acceptLegalTerms()
        seed()
        const { testUser } = await loginAndGoToCodes()
        await screen.findByText('4321')
        await pickCardAction(testUser, 'Excluir código', 1)
        expect(
            await screen.findByText('Todo aparelho que usa este código sai do aplicativo na hora. Não dá para desfazer.'),
        ).toBeInTheDocument()
    })

    it.each([
        ['partner_brand_exists', 'Este parceiro já tem um código para esta marca.'],
        ['brand_code_unavailable', 'Este código já está em uso. Escolha outro.'],
    ])('explains a refused create by its code: %s', async (errorCode, message) => {
        acceptLegalTerms()
        seed()
        createPartnerBrandMock.mockRejectedValue(new ApiError('prose the client must not read', 409, errorCode))
        const { testUser } = await loginAndGoToCodes()
        await screen.findByText('4321')
        await testUser.click((await screen.findByText('Adicionar código')).closest('button') as HTMLButtonElement)
        await screen.findByDisplayValue('0000')
        const selects = document.querySelectorAll('[role="dialog"] select')
        fireEvent.change(selects[0], { target: { value: 'p-vet' } })
        fireEvent.change(selects[1], { target: { value: 'b-pa' } })
        await testUser.click(screen.getByRole('button', { name: 'Adicionar' }))
        expect(await screen.findByText(message)).toBeInTheDocument()
    })
})
```

`createPartnerBrandMock` joins the hoisted mocks and the API factory's `createPartnerBrand`. `pickCardAction`'s third argument picks the card: cards sort as the grid sorts them, so if the delete lands on another card, pass the index the grid gives `4321`.

`CodeAnalyticsDialog.test.tsx` (moved): the prop is `code` plus `title`; rename `brand` fixtures to a `PartnerBrand` code row and assert the dialog title shows the `title` it is given.

- [ ] **Step 2: Run them to verify they fail**

Run: `cd admin && npx vitest run src/features/partners/components/CodeFormDialog.test.tsx src/features/partners/components/CodesGrid.test.tsx src/features/partners/components/CodeAnalyticsDialog.test.tsx` — Expected: FAIL, `Failed to resolve import "./CodeFormDialog"`, and the flow test timing out on `a[href="/codes"]` (no nav item yet).

- [ ] **Step 3: Implement `CodeFormDialog.tsx`**

```tsx
import { CloseButton, Dialog, Button, Input, Stack, Field, Box, HStack, IconButton, Checkbox } from "@chakra-ui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { MdRefresh } from "react-icons/md";
import type { Brand, PartnerBrand, PartnerResponse } from "@/features/partners";
import { AppSelect } from "@/components/ui";
import { FormField } from "@/components/common";
import { useLanguage } from "@/i18n";

export interface CodeSubmitData {
    partner_id: string;
    brand_id: string;
    code: string;
    revoke_sessions?: boolean;
}

interface Props {
    open: boolean;
    code: PartnerBrand | null;
    partners: PartnerResponse[];
    brands: Brand[];
    defaultPartnerId?: string;
    defaultBrandId?: string;
    onClose: () => void;
    onSubmit: (data: CodeSubmitData) => Promise<void>;
    onSuggestCode: () => Promise<string>;
}

export function CodeFormDialog({ open, code, partners, brands, defaultPartnerId, defaultBrandId, onClose, onSubmit, onSuggestCode }: Props) {
    const { t } = useLanguage();
    const isEdit = !!code;
    const isMountedRef = useRef(false);
    const [partnerId, setPartnerId] = useState("");
    const [brandId, setBrandId] = useState("");
    const [value, setValue] = useState("");
    const [codeError, setCodeError] = useState<string | null>(null);
    const [isSuggesting, setIsSuggesting] = useState(false);
    // Defaults to revoking: a code rotated because it leaked must not keep its sessions.
    const [revoke, setRevoke] = useState(true);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        isMountedRef.current = true;
        return () => { isMountedRef.current = false; };
    }, []);

    const suggest = useCallback(async () => {
        setIsSuggesting(true);
        try {
            const next = await onSuggestCode();
            if (!isMountedRef.current) return;
            setValue(next);
            setCodeError(null);
        } catch {
            if (isMountedRef.current) setCodeError(t('codeFormDialog.codeGenerateError'));
        } finally {
            if (isMountedRef.current) setIsSuggesting(false);
        }
    }, [onSuggestCode, t]);

    useEffect(() => {
        if (!open) return;
        setCodeError(null);
        setRevoke(true);
        setPartnerId(code?.partner_id ?? defaultPartnerId ?? "");
        setBrandId(code?.brand_id ?? defaultBrandId ?? "");
        setValue(code?.code ?? "");
        if (!code) void suggest();
    }, [open, code, defaultPartnerId, defaultBrandId, suggest]);

    const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
        setValue(digits);
        setCodeError(digits.length > 0 && digits.length < 4 ? t('codeFormDialog.codeDigitsError') : null);
    };

    // Only an actual rotation raises the question; retyping the same code is not one.
    const codeIsChanging = isEdit && value.length === 4 && value !== code.code;
    const isValid = partnerId !== "" && brandId !== "" && value.length === 4;

    const handleSubmit = async () => {
        if (!isValid) return;
        setIsLoading(true);
        try {
            await onSubmit({
                partner_id: partnerId,
                brand_id: brandId,
                code: value,
                ...(codeIsChanging ? { revoke_sessions: revoke } : {}),
            });
            onClose();
        } catch {
            // The grid has already shown the toast; the dialog stays open to correct.
        } finally {
            if (isMountedRef.current) setIsLoading(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()} closeOnInteractOutside={false}>
            <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                    <Dialog.Header>
                        <Dialog.Title>{isEdit ? t('codeFormDialog.editTitle') : t('codeFormDialog.addTitle')}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Stack gap={4}>
                            <FormField label={t('codeFormDialog.partnerLabel')}>
                                <AppSelect
                                    w="full"
                                    disabled={isEdit}
                                    label={t('codeFormDialog.partnerLabel')}
                                    placeholder="—"
                                    value={partnerId}
                                    onValueChange={setPartnerId}
                                    options={partners.map((p) => ({ value: p.id, label: p.name }))}
                                />
                            </FormField>
                            <FormField label={t('codeFormDialog.brandLabel')}>
                                <AppSelect
                                    w="full"
                                    label={t('codeFormDialog.brandLabel')}
                                    placeholder="—"
                                    value={brandId}
                                    onValueChange={setBrandId}
                                    options={brands.map((b) => ({ value: b.id, label: b.name }))}
                                />
                            </FormField>
                            <HStack align="end">
                                <Box flex="1">
                                    <FormField label={t('codeFormDialog.codeLabel')} errorText={codeError ?? undefined}>
                                        <Input value={value} onChange={handleCodeChange} placeholder="0000"
                                            inputMode="numeric" maxLength={4} fontFamily="mono" />
                                    </FormField>
                                </Box>
                                <IconButton aria-label={t('codeFormDialog.codeGenerateAria')} variant="ghost" size="sm"
                                    onClick={suggest} loading={isSuggesting} color="primary" _hover={{ bg: "primaryContainer" }}>
                                    <MdRefresh />
                                </IconButton>
                            </HStack>
                            {codeIsChanging && (
                                <Field.Root>
                                    <Checkbox.Root checked={revoke} onCheckedChange={(e) => setRevoke(e.checked === true)} alignItems="flex-start">
                                        <Checkbox.HiddenInput />
                                        <Checkbox.Control mt={1} borderColor="border"
                                            _checked={{ bg: "primary", borderColor: "primary", color: "onPrimary" }} />
                                        <Checkbox.Label textStyle="body" color="text">{t('codeFormDialog.revokeOnCodeChangeLabel')}</Checkbox.Label>
                                    </Checkbox.Root>
                                    <Field.HelperText textStyle="bodySm" color="muted">{t('codeFormDialog.revokeOnCodeChangeHelp')}</Field.HelperText>
                                </Field.Root>
                            )}
                        </Stack>
                    </Dialog.Body>
                    <Dialog.Footer gap={3}>
                        <Button variant="ghost" color="muted" _hover={{ bg: "border", color: "text" }} onClick={onClose} disabled={isLoading}>
                            {t('common.cancel')}
                        </Button>
                        <Button bg="primary" color="onPrimary" _hover={{ bg: "primaryHover" }} onClick={handleSubmit}
                            loading={isLoading} disabled={!isValid}>
                            {isEdit ? t('codeFormDialog.saveButton') : t('codeFormDialog.addConfirmButton')}
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger asChild>
                        <CloseButton size="sm" variant="ghost" aria-label={t('common.close')} disabled={isLoading} />
                    </Dialog.CloseTrigger>
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
```

The grid's submit handler turns `CodeSubmitData` into the request: create sends `{ partner_id, brand_id, code }`; update sends only the fields that differ from the row (`brand_id` if moved, `code` and `revoke_sessions` if rotated), so the move test above sees `{ partner_id, brand_id, code }` from the dialog and the grid trims it.

- [ ] **Step 4: Implement `CodesGrid.tsx`**

Model it on `BrandsGrid.tsx` (same imports, `usePageHeader('pageTitles.codes')`, `PageActions` with search, two `AppSelect` filters — partner, brand — and the add button, `SimpleGrid` of cards, `TablePagination`, `ConfirmDialog`). Each card's root carries `data-testid="code-card"`. Per card: the seller's logo on its plate (`useImageURLs` over the sellers' `logo_image_id`s), the seller's name as the `cardTitle`, the brand's name (`bodySm`, `muted`), the code (`bodySm`, `muted`, `fontFamily="mono"`), and the sessions line moved verbatim from the old `BrandsGrid` (keys renamed to `codes.activeSessions`/`codes.activeSessionsOne`). Card actions: `analytics` (opens `CodeAnalyticsDialog` with `title={\`${sellerName} · ${brandName}\`}`), `edit`, `delete` (destructive). Filters read and write `?partner=` and `?brand=` with `useSearchParams`, like `BrandsGrid`'s partner filter. Errors branch on `ApiError.code`:

```tsx
const errorDescription = (err: unknown): string => {
    if (err instanceof ApiError && err.code === 'partner_brand_exists') return t('codes.pairExistsError');
    if (err instanceof ApiError && err.code === 'brand_code_unavailable') return t('codes.codeInUseError');
    return t('codes.saveErrorDescription');
};
```

Submit:

```tsx
const handleSubmit = async (data: CodeSubmitData) => {
    try {
        if (editingCode) {
            const changes: UpdatePartnerBrandRequest = {};
            if (data.brand_id !== editingCode.brand_id) changes.brand_id = data.brand_id;
            if (data.code !== editingCode.code) {
                changes.code = data.code;
                changes.revoke_sessions = data.revoke_sessions;
            }
            await updateCode(editingCode.id, changes);
        } else {
            await createCode({ partner_id: data.partner_id, brand_id: data.brand_id, code: data.code });
        }
        toaster.create({ title: editingCode ? t('codes.updatedToast') : t('codes.addedToast'), type: "success", duration: 3000, closable: true });
    } catch (err) {
        toaster.create({
            title: editingCode ? t('codes.updateErrorToast') : t('codes.addErrorToast'),
            description: errorDescription(err),
            type: "error",
            duration: 4000,
            closable: true,
        });
        throw err;
    }
};
```

`CodeAnalyticsDialog.tsx` (moved): prop `code: PartnerBrand | null` plus `title: string`; it calls `getPartnerBrandLoginAnalytics(code.id)` and shows `title` in `Dialog.Title`; i18n keys stay under `brandAnalytics` except `loadError`/`openAria`, re-worded below.

`App.tsx`: `<Route path="/codes" element={<CodesGrid />} />` after `/brands`. `navigation.ts`: import `MdKey, MdOutlineKey` and add `{ labelKey: "nav.codes", path: "/codes", icon: MdOutlineKey, iconActive: MdKey, section: "management" }` after brands.

i18n (`pt`; `en`/`es` translate):

```ts
  nav: { /* … */ codes: 'Códigos' },
  pageTitles: { /* … */ codes: 'Códigos' },
  codes: {
    searchPlaceholder: 'Buscar parceiro, marca ou código...',
    emptyState: 'Nenhum código encontrado.',
    loadError: 'Não foi possível carregar os códigos.',
    partnerFilterLabel: 'Filtrar por parceiro',
    allPartnersOption: 'Todos os parceiros',
    brandFilterLabel: 'Filtrar por marca',
    allBrandsOption: 'Todas as marcas',
    addButton: 'Adicionar código',
    editAria: 'Editar código',
    deleteAria: 'Excluir código',
    deleteDialogTitle: 'Excluir o código {{code}}?',
    deleteDialogBody: 'Todo aparelho que usa este código sai do aplicativo na hora. Não dá para desfazer.',
    activeSessions: '{{count}} sessões ativas',
    activeSessionsOne: '1 sessão ativa',
    addedToast: 'Código adicionado',
    updatedToast: 'Código atualizado',
    removedToast: 'Código removido',
    addErrorToast: 'Erro ao adicionar código',
    updateErrorToast: 'Erro ao atualizar código',
    removeErrorToast: 'Erro ao remover código',
    pairExistsError: 'Este parceiro já tem um código para esta marca.',
    codeInUseError: 'Este código já está em uso. Escolha outro.',
    saveErrorDescription: 'Não foi possível salvar o código. Tente novamente.',
  },
  codeFormDialog: {
    addTitle: 'Adicionar código',
    editTitle: 'Editar código',
    partnerLabel: 'Parceiro que vende',
    brandLabel: 'Marca',
    codeLabel: 'Código de login (4 dígitos)',
    codeGenerateAria: 'Gerar novo código',
    codeDigitsError: 'O código deve ter 4 dígitos.',
    codeGenerateError: 'Não foi possível gerar um código.',
    revokeOnCodeChangeLabel: 'Encerrar as sessões abertas deste código',
    revokeOnCodeChangeHelp: 'Deixe marcado se o código vazou. Desmarque para corrigir um erro de digitação sem interromper quem está usando o app.',
    saveButton: 'Salvar',
    addConfirmButton: 'Adicionar',
  },
  brandAnalytics: { /* … */ loadError: 'Não foi possível carregar os acessos deste código.', openAria: 'Ver acessos do código' },
```

Delete the moved keys (`partnersBrandFormDialog.codeLabel`, `codeGenerateAria`, `codeDigitsError`, `codeGenerateError`, `revokeOnCodeChangeLabel`, `revokeOnCodeChangeHelp`, `partnersBrandsDialog.codeInUseError`, `brands.activeSessions*`) from all three files; the TypeScript dictionary type then catches any stale reader.

- [ ] **Step 5: Run them to verify they pass**

Run the two test files, then `scripts/verify-frontend.sh admin --full` (includes `check:tokens`, typecheck and build).

- [ ] **Step 6: Commit (if commits are on)**

`feat(admin): add the codes page`, staging exactly the task's files.

---

### Task 10: Partner cards and partner delete

**Files:**
- Modify: `admin/src/features/partners/components/PartnersGrid.tsx`, `PartnersGrid.test.tsx`
- Modify: `admin/src/i18n/translations/{pt,en,es}.ts`

**Interfaces:**
- Consumes: `partner.metadata.codesCount`, `ApiError.code`.

- [ ] **Step 1: Write the failing tests**

In `PartnersGrid.test.tsx` (its API factory already updated by Task 7), import `ApiError` from `@/lib/api` and add:

```tsx
describe('Partners, their brands and their codes', () => {
    it('shows owned brands and codes held, separately', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ name: 'Basso', metadata: { brandsCount: 2, codesCount: 3 } })]
        await loginToPartners()
        await screen.findByText('Basso')
        expect(screen.getByText('2 marcas')).toBeInTheDocument()
        expect(screen.getByText('3 códigos')).toBeInTheDocument()
    })

    it('explains why a partner whose brand is resold cannot be deleted', async () => {
        acceptLegalTerms()
        serverPartners = [partner({ name: 'Basso' })]
        deletePartnerMock.mockRejectedValue(new ApiError('prose the client must not read', 409, 'brand_resold'))
        await loginToPartners()
        const testUser = userEvent.setup()
        await screen.findByText('Basso')
        await pickCardAction(testUser, 'Excluir parceiro')
        await testUser.click(await screen.findByRole('button', { name: 'Confirmar' }))
        expect(
            await screen.findByText('Outro parceiro ainda vende uma marca deste parceiro. Exclua os códigos dele em Códigos primeiro.'),
        ).toBeInTheDocument()
    })
})
```

- [ ] **Step 2: Run them to verify they fail**

`cd admin && npx vitest run src/features/partners/components/PartnersGrid.test.tsx` — FAIL: no `3 códigos`, and no toast description.

- [ ] **Step 3: Implement**

Next to the existing brands count (`PartnersGrid.tsx:370`), render the codes count with the same `Text` styling:

```tsx
{partner.metadata?.codesCount ?? 0} {partner.metadata?.codesCount === 1 ? t('partners.codeSingular') : t('partners.codePlural')}
```

Add a card action `{ key: 'codes', label: t('partners.codesAria'), icon: <MdKey />, onSelect: () => navigate(\`/codes?partner=${partner.id}\`) }` beside the existing brands action. In the delete handler's `catch`, add `description: err instanceof ApiError && err.code === 'brand_resold' ? t('partners.resoldError') : undefined`. Change `partners.deleteDialogBody` to describe the new cascade.

i18n (`pt`): `codeSingular: 'código'`, `codePlural: 'códigos'`, `codesAria: 'Códigos'`, `resoldError: 'Outro parceiro ainda vende uma marca deste parceiro. Exclua os códigos dele em Códigos primeiro.'`, `deleteDialogBody: 'As marcas, os padrões e os códigos deste parceiro saem junto, e quem usa esses códigos perde o acesso na hora. Não dá para desfazer.'`; `en`/`es` translated.

- [ ] **Step 4: Run them to verify they pass**

Same test file, then `scripts/verify-frontend.sh admin --full`.

- [ ] **Step 5: Commit (if commits are on)**

`feat(admin): show codes held on each partner card`.

---

## Phase 3 — app/

### Task 11: Only its own partner — the isolation half

**Files:**
- Modify: `app/src/components/layout/Footer.tsx`, `Footer.test.tsx`
- Delete: `app/src/components/common/PartnerBanner.tsx`, `app/src/features/partners/hooks/` (both files), and its export from `app/src/features/partners/index.ts`
- Modify: `app/src/features/partners/storage/partnerStorage.ts` (add `replacePartners`)
- Create: `app/src/features/partners/storage/partnerStorage.test.ts`
- Modify: `app/src/features/auth/context/AuthProvider.tsx` (`syncPartnerToDB`)
- Modify: `app/src/features/partners/types/partnerBrands.ts` (`brand_id`)
- Create: `app/src/constants/credits.ts`

**Interfaces:**
- Produces: `replacePartners(partners: PartnerResponse[]): Promise<void>` (one transaction); `MHM_WEBSITE_URL`, `BASSO_WEBSITE_URL`; `AuthBrandResponse.brand_id?: string` (absent on a session cached before the change).

- [ ] **Step 1: Write the failing tests**

Rewrite the top of `Footer.test.tsx` so the footer no longer depends on a partner list. Task 12 extends these mocks; set them up now:

```tsx
import { render, screen } from '@testing-library/react'
import { ChakraProvider } from '@chakra-ui/react'
import { describe, expect, it, vi } from 'vitest'
import type { PartnerResponse } from '@/features/partners'
import { Footer } from '@/components/layout/Footer'
import { system } from '@/theme'

const { useAuthMock, useImageURLMock, useNavigationVariantMock } = vi.hoisted(() => ({
    useAuthMock: vi.fn(),
    useImageURLMock: vi.fn(),
    useNavigationVariantMock: vi.fn(),
}))

vi.mock('@/features/auth', () => ({ useAuth: useAuthMock }))
vi.mock('@/features/images', () => ({ useImageURL: useImageURLMock }))
vi.mock('@/components/layout/Navigation', () => ({ useNavigationVariant: useNavigationVariantMock }))

function renderFooter({ partner = null, url = null, variant = 'bar' }: {
    partner?: Partial<PartnerResponse> | null
    url?: string | null
    variant?: 'bar' | 'rail'
} = {}) {
    useAuthMock.mockReturnValue({ partner })
    useImageURLMock.mockReturnValue({ url, isLoading: false })
    useNavigationVariantMock.mockReturnValue(variant)
    render(
        <ChakraProvider value={system}>
            <Footer />
        </ChakraProvider>,
    )
}

describe('Footer credits', () => {
    it('links MHM and Basso without fetching any partner list', () => {
        renderFooter()
        expect(screen.getByAltText('MHM Logo').closest('a')).toHaveAttribute('href', 'https://www.instagram.com/mhmagro/')
        expect(screen.getByAltText('Basso Pancotte Logo').closest('a')).toHaveAttribute('href', 'https://bassopancotte.com.br')
    })
})
```

Delete the three `Footer partner logos` tests. The two `Footer bottom padding` tests keep their assertions and replace their mock setup and `render` with `renderFooter()` and `renderFooter({ variant })`.

Create `app/src/features/partners/storage/partnerStorage.test.ts` (`app/src/test/setup.ts` loads `fake-indexeddb/auto`):

```ts
import { describe, expect, it } from 'vitest'
import type { PartnerResponse } from '@/features/partners'
import { getAllPartners, replacePartners, savePartner } from './partnerStorage'

function partner(id: string): PartnerResponse {
    return { id, name: id, slug: id, logo_image_id: '', is_active: true, created_at: '', updated_at: '' }
}

describe('replacePartners', () => {
    // Devices cached every store's partner before brand sessions lost the list.
    it('leaves exactly the given partners, purging every other', async () => {
        await savePartner(partner('other-store'))
        await savePartner(partner('own'))
        await replacePartners([partner('own')])
        expect((await getAllPartners()).map((p) => p.id)).toEqual(['own'])
    })
})
```

- [ ] **Step 2: Run them to verify they fail**

`cd app && npx vitest run src/components/layout/Footer.test.tsx src/features/partners/storage/` — FAIL: the MHM logo has no anchor (the footer still reads `usePartners`, now unmocked and empty) and `replacePartners` is not exported.

- [ ] **Step 3: Implement**

`constants/credits.ts`:

```ts
// MHM produces the seed and Basso distributes it; both are credited on every
// screen, so their links are constants rather than a fetch of every partner.
export const MHM_WEBSITE_URL = 'https://www.instagram.com/mhmagro/'
export const BASSO_WEBSITE_URL = 'https://bassopancotte.com.br'
```

These two values are guesses until checked: the footer links today come from the `website_url` of the MHM and Basso partner records in production, which no test environment holds. Ask the user to read both from production admin (Parceiros) before this step, and use what they say in the constants and the test.

`Footer.tsx`: remove `usePartners` and the two `partners.find(...)` lookups; pass `MHM_WEBSITE_URL` and `BASSO_WEBSITE_URL`.

`partnerStorage.ts`:

```ts
// Clear and write in one transaction: a separate clear leaves a window where a
// read sees no partner, and this is also what purges partners cached before a
// brand session could only read its own.
export async function replacePartners(partners: PartnerResponse[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    partners.forEach((p) => store.put(p));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
```

(`STORE` is the file's existing `"partners"` constant.)

`AuthProvider.tsx` `syncPartnerToDB`: replace `await deletePartner(data.id); await savePartner(data);` with `await replacePartners([data]);` and fix the imports.

`partnerBrands.ts`: add `brand_id?: string;` with the comment `// The product this code sells. Absent on a session cached before the field existed.`

Delete `PartnerBanner.tsx` and `features/partners/hooks/`; remove `export * from "./hooks"` from `features/partners/index.ts`. Search for any other importer first: `grep -rn "usePartners\|PartnerBanner" app/src` must print nothing after the change.

- [ ] **Step 4: Run them to verify they pass**

Same tests, then `scripts/verify-frontend.sh app --full`.

- [ ] **Step 5: Commit (if commits are on)**

`fix(app): stop caching every partner on every device`.

---

### Task 12: The store in the footer

**Files:**
- Modify: `app/src/components/layout/Footer.tsx`, `Footer.test.tsx`

**Interfaces:**
- Consumes: `useAuth().partner` (the seller), `useImageURL(id)` from `@/features/images`, `logo_plate`.

- [ ] **Step 1: Write the failing tests**

Append to `Footer.test.tsx` (Task 11 set up `renderFooter` and the `useAuth`/`useImageURL` mocks):

```tsx
describe('Footer store slot', () => {
    const store = (overrides: Partial<PartnerResponse>) =>
        ({ id: 'p', slug: 'p', logo_image_id: 'img', is_active: true, created_at: '', updated_at: '', ...overrides })

    it('shows the store between MHM and Basso', () => {
        renderFooter({ partner: store({ name: 'Vetmais', logo_plate: 'light' }), url: 'blob:vetmais' })
        const alts = screen.getAllByRole('img').map((i) => i.getAttribute('alt'))
        expect(alts).toEqual(['MHM Logo', 'Vetmais', 'Basso Pancotte Logo'])
    })

    it('omits the store slot when the seller is Basso', () => {
        renderFooter({ partner: store({ name: 'Basso Pancotte' }), url: 'blob:basso' })
        expect(screen.getAllByRole('img')).toHaveLength(2)
    })

    it('puts a dark-plate store logo on its own dark patch', () => {
        renderFooter({ partner: store({ name: 'Germano', logo_plate: 'dark' }), url: 'blob:g' })
        expect(screen.getByAltText('Germano').parentElement).toHaveAttribute('data-plate', 'dark')
    })

    // A separator with nothing after it reads as a broken strip.
    it('shows only the credits and one separator while the logo URL is unresolved', () => {
        renderFooter({ partner: store({ name: 'Vetmais' }), url: null })
        expect(screen.getAllByRole('img')).toHaveLength(2)
        expect(screen.getAllByRole('separator')).toHaveLength(1)
    })
})
```

- [ ] **Step 2: Run them to verify they fail**

`cd app && npx vitest run src/components/layout/Footer.test.tsx` — FAIL: `['MHM Logo', 'Basso Pancotte Logo']` where three logos are expected.

- [ ] **Step 3: Implement**

In `Footer.tsx`, import `Flex`/`Image` from Chakra, `useAuth` from `@/features/auth` (as `Header.tsx` does), `useImageURL` from `@/features/images` and the `PartnerResponse` type, then:

```tsx
// Credits, not stores: a Basso rep's footer must not show Basso twice.
function isCredit(name: string): boolean {
    const n = name.toLowerCase()
    return n.includes('basso') || n.includes('mhm')
}

const LOGO_SEPARATOR_H = { base: "24px", sm: "32px", md: "40px", lg: "48px", xl: "58px" }

// Renders nothing until the logo resolves, separator included.
function StoreLogo({ partner }: { partner: PartnerResponse }) {
    const { url } = useImageURL(partner.logo_image_id)
    if (!url) return null
    const dark = partner.logo_plate === 'dark'
    return (
        <>
            <Separator orientation="vertical" h={LOGO_SEPARATOR_H} borderColor="onLogoPlate" />
            {/* Uploaded artwork is fixed ink: a light wordmark needs its own dark
                patch inside the strip's plate. */}
            <Flex data-plate={dark ? 'dark' : 'light'} align="center" bg={dark ? 'logoPlateDark' : undefined}
                borderRadius="control" px={dark ? 2 : 0} py={dark ? 1 : 0}
                h={{ base: "32px", sm: "40px", md: "50px", lg: "60px", xl: "72px" }}>
                <Image src={url} alt={partner.name} maxH="full" w="auto" objectFit="contain" />
            </Flex>
        </>
    )
}
```

In `Footer()`, `const { partner } = useAuth()`; render `{partner && !isCredit(partner.name) && <StoreLogo partner={partner} />}` right after the MHM `PartnerLogo`, before the existing `Separator`; that `Separator` uses `h={LOGO_SEPARATOR_H}` too. The heights mirror the `<picture>` sources' breakpoints. `Footer.tsx` is in `app/scripts/migrated-files.json`; `check:tokens` does not police `h`, and the spacing values above are on its scale.

- [ ] **Step 4: Run them to verify they pass**

Same test, then `scripts/verify-frontend.sh app --full`.

- [ ] **Step 5: Commit (if commits are on)**

`feat(app): show the store's logo in the footer`.

---

### Task 13: The report's logos

`drawWatermarksAndFooter` needs canvas, which jsdom lacks (`comparisonPdf.test.ts` mocks it for that reason), so the choice of which logos a report stamps moves into a pure module, `logoRow.ts`, that takes its fetch as an argument. `chrome.ts` keeps only the drawing.

**Files:**
- Create: `app/src/lib/pdf/logoRow.ts`, `app/src/lib/pdf/logoRow.test.ts`
- Modify: `app/src/lib/pdf/types.ts`, `watermark.ts`, `watermark.test.ts`, `pdf.ts` (fallbacks), `chrome.ts` (`drawWatermarksAndFooter`, `PDF_COLORS`), `index.ts`
- Modify: `app/src/features/calculator/hooks/usePdfWatermark.ts`, `app/src/features/brs/types.ts`
- Modify: tests constructing `WatermarkData`: `ComparisonPdfDialog.test.tsx:10`, `GeneratePDFDialog.test.tsx:116`, `comparisonPdf.test.ts:49`

**Interfaces:**
- Produces: `WatermarkData { partnerLogoUrl; partnerBrandLogoUrl; partnerLogoPlate: LogoPlate; partnerBrandLogoPlate: LogoPlate }`; `BUNDLED_FALLBACK_LOGO = '/logos/basso/basso.png'`; `LogoSlot { url: string | null; plate: LogoPlate; fallback: string | null }`; `LoadedLogo { dataUrl; plate; source }`; `loadLogos(slots: LogoSlot[], fetchImage: (url: string) => Promise<string>): Promise<LoadedLogo[] | null>`; `distinctLogos(logos: LoadedLogo[]): LoadedLogo[]`; `layoutFooterLogos(aspects: number[], pageWidth: number): FooterSlot[]`; `BrsBrand.brand_logo_plate?: LogoPlate`.

- [ ] **Step 1: Write the failing tests**

`logoRow.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
    distinctLogos,
    layoutFooterLogos,
    loadLogos,
    FOOTER_LOGO_HEIGHT_MM,
    FOOTER_LOGO_MAX_WIDTH_MM,
    FOOTER_LOGO_GAP_MM,
} from './logoRow'

const BASSO = '/logos/basso/basso.png'
const logo = (source: string) => ({ dataUrl: `data:${source}`, plate: 'light' as const, source })
// Serves only the listed URLs; everything else fails as an expired presign would.
const fetchOnly = (ok: string[]) => async (url: string) => {
    if (!ok.includes(url)) throw new Error(`unreachable: ${url}`)
    return `data:${url}`
}

describe('loadLogos', () => {
    it('stamps one Basso when both logos fail', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', plate: 'light', fallback: BASSO },
            { url: 'https://img/brand', plate: 'dark', fallback: BASSO },
        ], fetchOnly([BASSO]))
        expect(got?.map((l) => l.source)).toEqual([BASSO])
    })

    it('refuses a BRS report whose licensed logo fails', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', plate: 'light', fallback: BASSO },
            { url: 'https://img/licensed', plate: 'light', fallback: null },
        ], fetchOnly(['https://img/store', BASSO]))
        expect(got).toBeNull()
    })

    it('keeps a loaded logo’s plate and paints the stand-in light', async () => {
        const got = await loadLogos([
            { url: 'https://img/store', plate: 'dark', fallback: BASSO },
            { url: 'https://img/brand', plate: 'dark', fallback: BASSO },
        ], fetchOnly(['https://img/store', BASSO]))
        expect(got?.map((l) => [l.source, l.plate])).toEqual([['https://img/store', 'dark'], [BASSO, 'light']])
    })

    it('uses the stand-in for a slot that has no URL at all', async () => {
        const got = await loadLogos([{ url: null, plate: 'light', fallback: BASSO }], fetchOnly([BASSO]))
        expect(got?.map((l) => l.source)).toEqual([BASSO])
    })
})

describe('distinctLogos', () => {
    it('keeps order and every distinct logo', () => {
        expect(distinctLogos([logo('mhm'), logo('store'), logo('mhm'), logo('brand')]).map((l) => l.source))
            .toEqual(['mhm', 'store', 'brand'])
    })
})

describe('layoutFooterLogos', () => {
    it('centres the row and caps a wide wordmark', () => {
        const slots = layoutFooterLogos([1, 10], 210)
        expect(slots[0].width).toBeCloseTo(FOOTER_LOGO_HEIGHT_MM)
        expect(slots[1].width).toBe(FOOTER_LOGO_MAX_WIDTH_MM)
        expect(slots[1].height).toBeCloseTo(FOOTER_LOGO_MAX_WIDTH_MM / 10)
        const total = slots[0].width + FOOTER_LOGO_GAP_MM + slots[1].width
        expect(slots[0].x).toBeCloseTo((210 - total) / 2)
    })
})
```

`watermark.test.ts`: give `session` and `brs` plates (`partnerLogoPlate`, `partnerBrandLogoPlate`) and assert the BRS case keeps the session's partner plate and takes the BRS brand's plate:

```ts
it('pairs the session partner with the licensed brand, each with its own plate', () => {
    const session = { partnerLogoUrl: 'p', partnerLogoPlate: 'dark' as const, partnerBrandLogoUrl: 'b', partnerBrandLogoPlate: 'light' as const }
    const brs = { partnerLogoUrl: '', partnerLogoPlate: 'light' as const, partnerBrandLogoUrl: 'lic', partnerBrandLogoPlate: 'dark' as const }
    expect(resolveWatermark(true, session, brs)).toEqual({
        partnerLogoUrl: 'p', partnerLogoPlate: 'dark', partnerBrandLogoUrl: 'lic', partnerBrandLogoPlate: 'dark',
    })
})
```

- [ ] **Step 2: Run them to verify they fail**

`cd app && npx vitest run src/lib/pdf/` — FAIL: `Failed to resolve import "./logoRow"`, and the watermark test's `toEqual` missing both plate fields.

- [ ] **Step 3: Implement**

`logoRow.ts`:

```ts
import type { LogoPlate } from '@/utils/logoPlate'

export interface LogoSlot {
  url: string | null
  plate: LogoPlate
  // null: nothing may stand in for this logo (a BRS licence holder's), so the report is refused.
  fallback: string | null
}

export interface LoadedLogo {
  dataUrl: string
  plate: LogoPlate
  // Where the bytes came from: two slots that fell back share one source.
  source: string
}

// The logos a report stamps, in order, or null when one with no stand-in failed.
export async function loadLogos(
  slots: LogoSlot[],
  fetchImage: (url: string) => Promise<string>,
): Promise<LoadedLogo[] | null> {
  const loaded: LoadedLogo[] = []
  for (const slot of slots) {
    if (slot.url) {
      try {
        loaded.push({ dataUrl: await fetchImage(slot.url), plate: slot.plate, source: slot.url })
        continue
      } catch (e) {
        console.warn(`Could not load logo ${slot.url}:`, e)
      }
    }
    if (slot.fallback === null) return null
    try {
      // Bundled artwork is drawn for the light plate.
      loaded.push({ dataUrl: await fetchImage(slot.fallback), plate: 'light', source: slot.fallback })
    } catch (e) {
      console.warn(`Could not load fallback logo (${slot.fallback}):`, e)
    }
  }
  return distinctLogos(loaded)
}

// One stamp per distinct source, in order: two failed logos must not print Basso twice.
export function distinctLogos(logos: LoadedLogo[]): LoadedLogo[] {
  const seen = new Set<string>()
  return logos.filter((logo) => {
    if (seen.has(logo.source)) return false
    seen.add(logo.source)
    return true
  })
}

export const FOOTER_LOGO_HEIGHT_MM = 10
export const FOOTER_LOGO_MAX_WIDTH_MM = 36
export const FOOTER_LOGO_GAP_MM = 7

export interface FooterSlot {
  x: number
  width: number
  height: number
}

// One height for every footer logo, a wide wordmark capped so it cannot crowd the row.
export function layoutFooterLogos(aspects: number[], pageWidth: number): FooterSlot[] {
  const widths = aspects.map((a) => Math.min(FOOTER_LOGO_HEIGHT_MM * a, FOOTER_LOGO_MAX_WIDTH_MM))
  const total = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, widths.length - 1) * FOOTER_LOGO_GAP_MM
  let x = (pageWidth - total) / 2
  return widths.map((width, i) => {
    const slot = { x, width, height: width / aspects[i] }
    x += width + FOOTER_LOGO_GAP_MM
    return slot
  })
}
```

`types.ts`: add `partnerLogoPlate: LogoPlate; partnerBrandLogoPlate: LogoPlate;` to `WatermarkData` (import the type from `@/utils/logoPlate`).

`watermark.ts` BRS branch:

```ts
  return {
    partnerLogoUrl: sessionWatermark.partnerLogoUrl,
    partnerLogoPlate: sessionWatermark.partnerLogoPlate,
    partnerBrandLogoUrl: brsWatermark.partnerBrandLogoUrl,
    partnerBrandLogoPlate: brsWatermark.partnerBrandLogoPlate,
  };
```

`pdf.ts`:

```ts
// Basso stands in for any logo that fails to load (the commercial manager's call),
// never for a BRS licence holder's. Full size: it is resampled before embedding.
export const BUNDLED_FALLBACK_LOGO = '/logos/basso/basso.png'
export const BUNDLED_WATERMARK_FALLBACKS: WatermarkFallbacks = {
  partnerLogo: BUNDLED_FALLBACK_LOGO,
  partnerBrandLogo: BUNDLED_FALLBACK_LOGO,
}
```

`chrome.ts`: add to `PDF_COLORS`

```ts
  // gray.900 (#151A16) in tokens.ts: move the ramp, move this.
  logoPlateDark: [21, 26, 22] as [number, number, number],
```

In `drawWatermarksAndFooter`, replace the `watermarks` array and the whole `for (const wm of watermarks)` loop with a load through `loadLogos`, then size the stamps from what loaded (the sizing body is today's, unchanged):

```ts
const loaded = await loadLogos([
  { url: watermarkData.partnerLogoUrl || null, plate: watermarkData.partnerLogoPlate, fallback: watermarkFallbacks.partnerLogo },
  { url: watermarkData.partnerBrandLogoUrl || null, plate: watermarkData.partnerBrandLogoPlate, fallback: watermarkFallbacks.partnerBrandLogo },
], fetchImageAsDataUrl)
if (loaded === null) {
  console.warn('A logo that nothing may stand in for failed to load; refusing the report.')
  return false
}

// Decoded once and stamped per page: a two-page report would otherwise pay for the
// fetch and alpha bake twice.
const stamps: { dataUrl: string; width: number; height: number }[] = []
for (const logo of loaded) {
  try {
    const { width: naturalW, height: naturalH } = await getImageDimensions(logo.dataUrl)
    const aspect = naturalW / naturalH
    const idealH = Math.sqrt(WATERMARK_TARGET_AREA / aspect)
    const fit = Math.min(1, WATERMARK_MAX_WIDTH / (idealH * aspect), WATERMARK_MAX_HEIGHT / idealH)
    const renderH = idealH * fit
    const renderW = renderH * aspect
    const { dataUrl: faded } = await loadImageWithOpacity(
      logo.dataUrl,
      WATERMARK_OPACITY,
      Math.round((renderH / MM_PER_INCH) * WATERMARK_DPI),
    )
    stamps.push({ dataUrl: faded, width: renderW, height: renderH })
  } catch (e) {
    console.warn(`Could not render watermark (${logo.source}):`, e)
  }
}
```

Replace everything from `const logoH = 10` through the `bassoData` fetch with:

```ts
const logoY = footerY - 1

let mhm: LoadedLogo | null = null
try {
  mhm = { dataUrl: await fetchImageAsDataUrl('/logos/mhm/mhm_160.png'), plate: 'light', source: 'mhm' }
} catch (e) {
  console.warn('Could not load MHM logo:', e)
}
// MHM is the producer's credit; the seller and the brand are the watermark's logos.
const row = distinctLogos(mhm ? [mhm, ...loaded] : loaded)
const footerPx = Math.round((FOOTER_LOGO_HEIGHT_MM / MM_PER_INCH) * 300)
const footerImages: { dataUrl: string; aspect: number; plate: LogoPlate }[] = []
for (const logo of row) {
  try {
    const { dataUrl, width, height } = await loadImageWithOpacity(logo.dataUrl, 1, footerPx)
    footerImages.push({ dataUrl, aspect: width / height, plate: logo.plate })
  } catch (e) {
    console.warn(`Could not render footer logo (${logo.source}):`, e)
  }
}
const footerSlots = layoutFooterLogos(footerImages.map((f) => f.aspect), 210)
```

and in the per-page loop replace the `if (mhmData)` and `if (bassoData)` draws with:

```ts
  footerImages.forEach((img, i) => {
    const slot = footerSlots[i]
    const y = logoY + (FOOTER_LOGO_HEIGHT_MM - slot.height) / 2
    // Uploaded artwork is fixed ink: a light wordmark needs its own dark patch.
    if (img.plate === 'dark') {
      doc.setFillColor(...colors.logoPlateDark)
      doc.roundedRect(slot.x - 1.5, y - 1.5, slot.width + 3, slot.height + 3, 1.5, 1.5, 'F')
    }
    doc.addImage(img.dataUrl, 'PNG', slot.x, y, slot.width, slot.height)
  })
```

Import `loadLogos`, `distinctLogos`, `layoutFooterLogos`, `FOOTER_LOGO_HEIGHT_MM` and the `LoadedLogo` type from `./logoRow`, and `LogoPlate` from `@/utils/logoPlate`. Add `export * from './logoRow'` to `index.ts`. Add `logoPlateDark: [0, 0, 0]` to the `PDF_COLORS` mock in `comparisonPdf.test.ts` so the mock keeps the real shape.

`brs/types.ts`: add `brand_logo_plate?: LogoPlate;` with the comment `// Absent on a record cached before the field existed: the light default.`

`usePdfWatermark.ts`:
- The licensed-brand branch's inline `resolvedBrand` gains `brand_logo_plate: brand.logo_plate`.
- The BRS effect's last line becomes `setBrsWatermarkData({ partnerLogoUrl: '', partnerLogoPlate: 'light', partnerBrandLogoUrl, partnerBrandLogoPlate: resolvedBrand.brand_logo_plate ?? 'light' });` (the partner half is filled from the session at generate time, as its comment says).
- In `resolveForGeneration`, declare `let partnerLogoPlate: LogoPlate = 'light'` beside `partnerLogoUrl` and set it from `partnerData.logo_plate ?? 'light'` where the URL is set; build `sessionWatermark` as `{ partnerLogoUrl, partnerLogoPlate, partnerBrandLogoUrl, partnerBrandLogoPlate: brand?.logo_plate ?? 'light' }`.
- Its BRS fallbacks become `{ partnerLogo: BUNDLED_FALLBACK_LOGO, partnerBrandLogo: null }`, importing `BUNDLED_FALLBACK_LOGO` from the same dynamic `import("@/lib/pdf")` as `BUNDLED_WATERMARK_FALLBACKS`.

Update the three test fixtures that build `WatermarkData` with both plates (`'light'`).

- [ ] **Step 4: Run them to verify they pass**

`cd app && npx vitest run src/lib/pdf/ src/features/calculator/` — PASS. Then `scripts/verify-frontend.sh app --full`. The paint itself (patch behind a dark logo, row centred, one Basso) is checked in Task 14 on a real PDF.

- [ ] **Step 5: Commit (if commits are on)**

`feat(app): print the store and brand in the report footer`.

---

## Phase 4 — Proof and paperwork

### Task 14: Chromium checks against the full stack

No new code; this is the evidence jsdom cannot give. Use the `playwright-chromium` skill for the driver and `run-sator`'s `with-stack.sh` so start, check and teardown happen in one Bash call.

- [ ] **Step 1:** `./run migrate` (applies `00027` to the local dev database), then seed through the admin UI or the API: partners Basso, Vetmais, Germano (dark-plate logo); brands Ponto Alto (Basso, `can_sell_brs`, default BRS) and Nova Safra (Basso, `can_sell_brs`), each with one standard of a different name, and Golden (Germano's own label); codes `1111` (Basso → Ponto Alto), `4321` (Vetmais → Ponto Alto), `3333` (Germano → Golden).
- [ ] **Step 2: admin/** at 1440 and 390, light and dark: Marcas shows "2 códigos" on Ponto Alto and no code; Códigos lists three rows, filters by `?brand=` and `?partner=`, rotates a code with the revoke box, and refuses deleting Ponto Alto with the `brand_resold` toast. Screenshot each.
- [ ] **Step 3: app/** signed in with `4321`: the footer reads MHM | Vetmais | Basso; with `1111` it reads MHM | Basso; with `3333` Germano's logo sits on a dark patch. Generate a PDF for a non-BRS and a BRS cultivar from `4321`: watermark Vetmais + Ponto Alto, footer MHM | Vetmais | Ponto Alto. Open the PDFs and screenshot them.
- [ ] **Step 4: Review Focus 3 live.** Keep the `4321` app open, move `4321` to Nova Safra in admin, and confirm the app swaps to Nova Safra's standard without signing out.
- [ ] **Step 5: Fallback.** Block the presigned image host in the browser context (Playwright `route(..., r => r.abort())`), generate a non-BRS PDF: one Basso watermark, footer MHM | Basso. A BRS PDF must refuse with the logo error.
- [ ] **Step 6:** Record what was checked, at which widths and themes, in `docs/STATUS.md` (Task 15).

### Task 15: Version and docs

**Files:**
- Modify: `VERSION` and its copies via `./bump-version.sh minor`
- Modify: `docs/HANDOFF.md` (§1 sign-in sentence, §2.3 BRS resolution, the auth section's brand subject, the image-visibility paragraph, the runbook's "bundled MHM and Basso logos" entry and "A brand should no longer have access"), `docs/STATUS.md` (a dated entry: what landed, the Task 14 evidence, the admin merge still to do), `api/README.md`, `admin/README.md`, `CLAUDE.md` (the `partner_brands/auth` mapper line, "Changing a brand's `code` revokes…" → a code, `logo_plate` "on partner and brand" → partner and `brands`, the palette-hex locations gain `lib/pdf/chrome.ts`)

- [ ] **Step 1:** Run `./bump-version.sh minor` from the repo root; confirm `VERSION` reads `5.4.0` and `git diff --stat` shows only the copies the script owns.
- [ ] **Step 2:** Make the doc edits above. Every sentence that says "a brand signs in with a code" becomes "a code — a partner selling a brand — signs in"; every "brand" that means the product stays "brand".
- [ ] **Step 3:** `grep -rn "partnerbrands\|partner_brand_id\|ListPartnersWithBrands\|usePartners\|PartnerBanner" api app/src admin/src docs CLAUDE.md` — every hit must be intentional (historical STATUS entries are fine).
- [ ] **Step 4: Commit (if commits are on)** — `docs: describe resellers and bump to 5.4.0`. Per CLAUDE.md, `vercel.json`'s `ignoreCommand` diffs only the head commit: if this lands on top of the app/admin commits, the frontends' last deployable commit must be the head when pushed. Order the final commits so an `app/` and an `admin/` change are in the head commit, or tell the user before any push.

### Task 16: Final verification and handoff

- [ ] **Step 1:** `verify-api.sh`, the full integration block (zero SKIP), `verify-frontend.sh app --full`, `verify-frontend.sh admin --full`, and both apps' `npm run check:tokens`, `check:csp`, `check:sw`.
- [ ] **Step 2: Final review.** Launch a fresh `general-purpose` agent with `model: "opus"`. Give it the spec path, this plan's path and the range `$(git log --format=%H -1 --grep='add the reseller design and its implementation plan')..HEAD` (the commit that added this plan, which ticking boxes would not move; add the working-tree diff if commits are off). Ask it to review the whole branch against the spec and Review Focus, and to report findings ranked by severity, without editing. Fix the confirmed ones, rerun Step 1, and tell the user which findings you skipped and why.
- [ ] **Step 3:** Use `superpowers:verification-before-completion`, then report to the user: what landed on `development`, the evidence from Task 14, and what is left for them — compare Sempre's copies' standards before deploy; after deploy, move `1010` → Nova Safra and `9999` → Ponto Alto, delete the two "Sempre Ag Tech" brands, create Vetmais's Ponto Alto code, untick `is_brs` on Piatã. Do not push; ask. Remind them the session can go back to their usual model (`/model`).
