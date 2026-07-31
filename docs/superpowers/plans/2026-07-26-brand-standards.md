# Brand-Owned Standards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the two global `pms_podium`/`pms_golden` columns with brand-owned standards whose PMS values live in shareable sets.

**Architecture:** Three new tables. `brand_standards` is the standard as the admin thinks of it — one brand, one name. It points at a `pms_sets` row, which owns the cultivar-to-PMS matrix in `pms_set_values`. Two brands sharing values point at one set; renaming touches only `brand_standards.name`, so names stay private while values are shared. A new `internal/standard/` Go domain follows the existing handler/service/model+mapper/dto layering. `pms_sets` is never shown to the admin. Task 8 originally surfaced standards inside the Brands edit dialog; Task 8b (addendum, added after a separate top-level Brands nav page shipped outside this plan) moves that CRUD to its own top-level Standards page instead, filterable by brand and linked from each brand's card — see Task 8b.

**Tech Stack:** Go 1.x + pgx/v5 + sqlc + goose migrations; React 19 + TypeScript + Chakra 3 + Vite in `admin/` and `app/`; vitest.

**Spec:** `docs/superpowers/specs/2026-07-26-brand-standards-design.md`

## Global Constraints

- Never hand-edit `api/internal/db/sqlc/` — run `sqlc generate` from `api/` after touching `internal/db/queries/` or `internal/db/migrations/`.
- Every write follows: pgx transaction → `sqlc.New(tx)` querier → write → `CreateEvent` in the same tx → commit → `s.e.Broadcast(event)` only after commit succeeds.
- SSE entity literal is exactly `brand_standards` (plural table name, matching `cultivars` / `partner_brands` / `users`). The same literal must appear in both frontends' event providers.
- All domain errors go in `internal/my_errors` and must be added to the `HTTPStatus` switch.
- Frontend feature modules are imported through their barrel `index.ts` only.
- Standard names are user data — never routed through i18n.
- Portuguese-first for user-facing strings; check `src/i18n/locale.ts` and add keys to all three of `{en,es,pt}.ts` in each app.
- Verification per component (mirrors CI): `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`; `cd admin` (or `app`) `&& npm test && npx tsc -b --noEmit && npm run lint`.
- Integration tests carry `//go:build integration` and need a live postgres: `./run up -d` from the repo root first, then `cd api && go test -tags integration ./internal/server/`. Always `./run down` in the same session.
- Never commit unless the plan step says to, and never push.

---

## File Structure

**Created — api/**
- `internal/db/migrations/00019_add_brand_standards.sql` — tables, backfill, drop old columns
- `internal/db/queries/standards.sql` — sqlc queries for all three tables
- `internal/standard/model.go` — domain models
- `internal/standard/dto.go` — request/response shapes
- `internal/standard/mapper.go` — sqlc row ↔ model ↔ DTO, plus numeric helpers
- `internal/standard/service.go` — business logic and transactions
- `internal/standard/handler.go` — HTTP handlers
- `internal/standard/service_test.go` — pure-function validator tests

**Modified — api/**
- `internal/my_errors/errors.go` + its `HTTPStatus` switch
- `internal/server/routes.go` — wire service, handler, routes
- `internal/cultivar/{model,dto,mapper,service,handler}.go` — remove PMS fields
- `internal/db/queries/cultivars.sql` — remove PMS columns
- `internal/server/integration_test.go` — DB-level coverage
- `VERSION` via `./bump-version.sh major`

**Created — admin/**
- `src/features/standards/types/standards.ts`
- `src/features/standards/api/standards.ts`
- `src/features/standards/components/{StandardsSection,StandardDialog,RenameStandardDialog,PmsGrid}.tsx`
- `src/features/standards/index.ts`

**Modified — admin/**
- partner brand detail screen — mount `StandardsSection` (Task 8; relocated
  again by Task 8b once the standalone Standards page exists)
- `src/features/cultivars/**` — drop PMS columns and fields
- `src/i18n/translations/{en,es,pt}.ts`

**Created — admin/ (Task 8b addendum)**
- `src/features/standards/components/StandardsPage.tsx`

**Modified — admin/ (Task 8b addendum)**
- `src/constants/navigation.ts` — add the Standards nav item
- `src/App.tsx` — add the `/standards` route
- `src/features/partners/components/PartnerBrandFormDialog.tsx` — remove the `StandardsSection` mount
- `src/features/partners/components/BrandsGrid.tsx` — add the link to the filtered Standards page
- `src/features/standards/index.ts` — export `StandardsPage`
- `src/i18n/translations/{en,es,pt}.ts` — nav label and any new page strings

**Created — app/**
- `src/features/standards/{types,api,index}.ts`

**Modified — app/**
- `src/lib/db/index.ts` — `DB_VERSION` 3 → 4, new `standards` store
- `src/features/calculator/types/spvCalculator.ts`
- `src/features/calculator/utils/spvCalculations.ts`
- `src/features/calculator/components/SPVCalculator.tsx`
- `src/lib/pdf/pdf.ts`
- `src/features/cultivars/types/cultivars.ts`
- `src/i18n/translations/{en,es,pt}.ts`

---

### Task 1: Schema, backfill, and generated queries

**Files:**
- Create: `api/internal/db/migrations/00019_add_brand_standards.sql`
- Create: `api/internal/db/queries/standards.sql`
- Modify: `api/internal/db/queries/cultivars.sql`

**Interfaces:**
- Consumes: nothing (first task)
- Produces: tables `pms_sets`, `pms_set_values`, `brand_standards`; sqlc methods `CreatePmsSet`, `CopyPmsSetValues`, `CreateBrandStandard`, `ListBrandStandardsByBrand`, `GetBrandStandardByID`, `UpdateBrandStandardName`, `UpdateBrandStandardPmsSet`, `DeleteBrandStandard`, `CountStandardsByPmsSet`, `DeletePmsSet`, `ListSharingBrands`, `ListPmsValuesByStandard`, `UpsertPmsValue`, `DeletePmsValue`, `ListStandardsWithPmsByBrand`. All `sqlc.Querier` methods; `pms` columns arrive as `pgtype.Numeric`.

- [ ] **Step 1: Write the migration**

The backfill loop below has been validated against Postgres 16. The regex guard is load-bearing: production `pms_podium` is `TEXT`, so a non-numeric value would abort the whole migration on `::numeric`.

```sql
-- +goose Up
-- +goose StatementBegin
CREATE TABLE pms_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE pms_set_values (
    pms_set_id UUID NOT NULL REFERENCES pms_sets(id) ON DELETE CASCADE,
    cultivar_id UUID NOT NULL REFERENCES cultivars(id) ON DELETE CASCADE,
    pms NUMERIC(10,3) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (pms_set_id, cultivar_id)
);

CREATE TABLE brand_standards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_brand_id UUID NOT NULL REFERENCES partner_brands(id) ON DELETE CASCADE,
    pms_set_id UUID NOT NULL REFERENCES pms_sets(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (partner_brand_id, name)
);

CREATE INDEX idx_brand_standards_partner_brand_id ON brand_standards(partner_brand_id);
CREATE INDEX idx_brand_standards_pms_set_id ON brand_standards(pms_set_id);
CREATE INDEX idx_pms_set_values_cultivar_id ON pms_set_values(cultivar_id);
-- +goose StatementEnd

-- +goose StatementBegin
DO $$
DECLARE
    b RECORD;
    actor UUID;
    set_a UUID;
    set_b UUID;
    name_a TEXT;
    name_b TEXT;
BEGIN
    SELECT COALESCE((SELECT id FROM users ORDER BY created_at LIMIT 1),
                    '00000000-0000-0000-0000-000000000000'::uuid) INTO actor;

    FOR b IN
        SELECT pb.id, p.name AS partner_name
        FROM partner_brands pb
        JOIN partners p ON p.id = pb.partner_id
    LOOP
        IF b.partner_name ILIKE '%basso%' THEN
            name_a := 'Podium';
            name_b := 'Golden';
        ELSE
            name_a := 'Revestida';
            name_b := 'Grafitada';
        END IF;

        INSERT INTO pms_sets (created_by, updated_by) VALUES (actor, actor) RETURNING id INTO set_a;
        INSERT INTO pms_sets (created_by, updated_by) VALUES (actor, actor) RETURNING id INTO set_b;

        INSERT INTO pms_set_values (pms_set_id, cultivar_id, pms)
        SELECT set_a, c.id, c.pms_podium::numeric FROM cultivars c
        WHERE c.pms_podium ~ '^[0-9]+(\.[0-9]+)?$' AND c.pms_podium::numeric <> 0;

        INSERT INTO pms_set_values (pms_set_id, cultivar_id, pms)
        SELECT set_b, c.id, c.pms_golden::numeric FROM cultivars c
        WHERE c.pms_golden ~ '^[0-9]+(\.[0-9]+)?$' AND c.pms_golden::numeric <> 0;

        INSERT INTO brand_standards (partner_brand_id, pms_set_id, name, created_by, updated_by)
        VALUES (b.id, set_a, name_a, actor, actor),
               (b.id, set_b, name_b, actor, actor);
    END LOOP;
END $$;
-- +goose StatementEnd

-- +goose StatementBegin
ALTER TABLE cultivars DROP COLUMN pms_podium, DROP COLUMN pms_golden;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE cultivars
    ADD COLUMN pms_golden TEXT NOT NULL DEFAULT '0.0',
    ADD COLUMN pms_podium TEXT NOT NULL DEFAULT '0.0';

DROP TABLE brand_standards;
DROP TABLE pms_set_values;
DROP TABLE pms_sets;
-- +goose StatementEnd
```

The down migration is lossy by design: it restores the columns at their default rather than reconstructing per-brand values, because the forward direction fans one global pair out into N per-brand sets with no single correct inverse.

- [ ] **Step 2: Write the sqlc queries**

Create `api/internal/db/queries/standards.sql`:

```sql
-- name: CreatePmsSet :one
INSERT INTO pms_sets (created_by, updated_by)
VALUES ($1, $1)
RETURNING *;

-- name: CopyPmsSetValues :exec
INSERT INTO pms_set_values (pms_set_id, cultivar_id, pms)
SELECT $1, cultivar_id, pms FROM pms_set_values WHERE pms_set_id = $2;

-- name: CountStandardsByPmsSet :one
SELECT COUNT(*) FROM brand_standards WHERE pms_set_id = $1;

-- name: DeletePmsSet :exec
DELETE FROM pms_sets WHERE id = $1;

-- name: CreateBrandStandard :one
INSERT INTO brand_standards (partner_brand_id, pms_set_id, name, created_by, updated_by)
VALUES ($1, $2, $3, $4, $4)
RETURNING *;

-- name: GetBrandStandardByID :one
SELECT * FROM brand_standards WHERE id = $1;

-- name: ListBrandStandardsByBrand :many
SELECT * FROM brand_standards WHERE partner_brand_id = $1 ORDER BY name ASC;

-- name: ListSharingBrands :many
SELECT pb.id, pb.name
FROM brand_standards bs
JOIN partner_brands pb ON pb.id = bs.partner_brand_id
WHERE bs.pms_set_id = $1 AND bs.id <> $2
ORDER BY pb.name ASC;

-- name: UpdateBrandStandardName :one
UPDATE brand_standards
SET name = $2, updated_by = $3, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: UpdateBrandStandardPmsSet :one
UPDATE brand_standards
SET pms_set_id = $2, updated_by = $3, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: DeleteBrandStandard :exec
DELETE FROM brand_standards WHERE id = $1;

-- name: ListPmsValuesByStandard :many
SELECT c.id AS cultivar_id, c.name AS cultivar_name, v.pms
FROM cultivars c
LEFT JOIN pms_set_values v
       ON v.cultivar_id = c.id AND v.pms_set_id = $1
ORDER BY c.name ASC;

-- name: UpsertPmsValue :exec
INSERT INTO pms_set_values (pms_set_id, cultivar_id, pms)
VALUES ($1, $2, $3)
ON CONFLICT (pms_set_id, cultivar_id)
DO UPDATE SET pms = EXCLUDED.pms, updated_at = NOW();

-- name: DeletePmsValue :exec
DELETE FROM pms_set_values WHERE pms_set_id = $1 AND cultivar_id = $2;

-- name: ListStandardsWithPmsByBrand :many
SELECT bs.id AS standard_id, bs.name AS standard_name, v.cultivar_id, v.pms
FROM brand_standards bs
LEFT JOIN pms_set_values v ON v.pms_set_id = bs.pms_set_id
WHERE bs.partner_brand_id = $1
ORDER BY bs.name ASC;
```

`ListPmsValuesByStandard` takes the *set* id, not the standard id, so the service resolves the standard first. This keeps the query honest about what it reads.

- [ ] **Step 3: Remove PMS columns from cultivar queries**

In `api/internal/db/queries/cultivars.sql`, delete `pms_golden, pms_podium` from every explicit column list — `ListCultivars`, `GetCultivarByID`, `GetCultivarByName`, `GetCultivarWithDetailsByID`, `ListCultivarsWithDetails` — and from `CreateCultivar` / `UpdateCultivar` params.

- [ ] **Step 4: Generate and verify the migration runs**

```bash
cd api && sqlc generate
cd /home/samuel/code/sator && ./run up -d && ./run migrate
```
Expected: migration `00019` applies with no error. Confirm the backfill:
```bash
./run logs api | tail -20
```
Then tear down: `./run down`

> **Ordering note (fixed after plan review):** `sqlc generate` above already
> removes `PmsGolden`/`PmsPodium` from every generated cultivar struct, since
> Step 3 dropped those columns from the queries. That leaves
> `api/internal/cultivar/{model,dto,mapper,service,handler}.go` referencing
> fields that no longer exist — a whole-repo `go build ./...` is broken from
> this point until the fix below runs. The plan originally deferred that fix
> to Task 5, which sits after Tasks 2-4's own `go build ./...` verification
> steps; those steps cannot pass in between through no fault of the
> standard-domain code being built. Fixing it here instead, immediately
> after generation, keeps the whole repo buildable for every task that
> follows. Task 5 has been reduced to just the version bump.

- [ ] **Step 5: Strip PMS from the cultivar domain (moved up from the original Task 5)**

- `model.go` — drop `PmsGolden`, `PmsPodium` from `CultivarModel` (was cited at `:17-18`; re-locate by field name, this plan's line numbers may have drifted).
- `dto.go` — drop them from the create request, update request and response (was cited at `:16-17,26-27,32-33`).
- `mapper.go` — drop them from every mapping (was cited at `:18-19,31-32,192-193,254-255`).
- `service.go` — drop the parameters and the `updatePmsPodium`/`updatePmsGolden` blocks (was cited at `:32-52,80-131`).
- `handler.go` — drop them from request handling (was cited at `:37-38,71-72`).

This produces `CultivarService.CreateCultivar(ctx, name string, actorID uuid.UUID)` and `UpdateCultivar(ctx, name *string, cultivarID, actorID uuid.UUID)` — both lose their PMS parameters.

- [ ] **Step 6: Verify the compiler found every site**

Run: `cd api && go build ./... 2>&1 | head -30`
Expected: clean build. Any remaining reference is a compile error naming the exact file and line — fix and rerun until clean.

- [ ] **Step 7: Commit**

```bash
git add api/internal/db/migrations/00019_add_brand_standards.sql api/internal/db/queries/ api/internal/db/sqlc/ api/internal/cultivar/
git commit -m "feat(api): add brand_standards tables and strip global PMS from cultivars"
```

---

### Task 2: Standard domain — models, DTOs, mappers

**Files:**
- Create: `api/internal/standard/model.go`, `api/internal/standard/dto.go`, `api/internal/standard/mapper.go`
- Test: `api/internal/standard/service_test.go`

**Interfaces:**
- Consumes: sqlc types from Task 1.
- Produces:
  - `StandardModel{ID, PartnerBrandID, PmsSetID uuid.UUID; Name string; CreatedBy, UpdatedBy uuid.UUID; CreatedAt, UpdatedAt time.Time}`
  - `SharingBrandModel{BrandID uuid.UUID; BrandName string}`
  - `StandardWithSharingModel{StandardModel; SharedWith []SharingBrandModel}`
  - `PmsValueModel{CultivarID uuid.UUID; CultivarName string; Pms *float64}` — `nil` means unrecorded
  - `StandardWithPmsModel{ID uuid.UUID; Name string; Pms map[uuid.UUID]float64}`
  - `SourceMode string` with `SourceEmpty`/`SourceCopy`/`SourceShare` = `"empty"`/`"copy"`/`"share"`
  - `func ToNumeric(v float64) (pgtype.Numeric, error)` and `func NumericToFloat(n pgtype.Numeric) *float64`
  - `func validateStandardName(name string) error`, `func validateCreateSource(mode SourceMode, from *uuid.UUID) error`

- [ ] **Step 1: Write the failing validator tests**

These mirror `cultivar/service_test.go`, which tests pure functions only — no DB, no mocks.

```go
package standard

import (
	"errors"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

func TestValidateStandardName(t *testing.T) {
	tests := []struct {
		name    string
		input   string
		wantErr error
	}{
		{"a normal name", "Revestida", nil},
		{"empty is rejected", "", myerrors.ErrStandardNameRequired},
		{"whitespace only is rejected", "   ", myerrors.ErrStandardNameRequired},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateStandardName(tt.input)
			if tt.wantErr == nil && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr != nil && !errors.Is(err, tt.wantErr) {
				t.Fatalf("expected %v, got %v", tt.wantErr, err)
			}
		})
	}
}

func TestValidateCreateSource(t *testing.T) {
	id := uuid.New()

	tests := []struct {
		name    string
		mode    SourceMode
		from    *uuid.UUID
		wantErr error
	}{
		{"empty needs no source", SourceEmpty, nil, nil},
		{"empty ignores a stray source", SourceEmpty, &id, nil},
		{"copy needs a source", SourceCopy, nil, myerrors.ErrSourceStandardRequired},
		{"copy with a source", SourceCopy, &id, nil},
		{"share needs a source", SourceShare, nil, myerrors.ErrSourceStandardRequired},
		{"share with a source", SourceShare, &id, nil},
		{"unknown mode is rejected", SourceMode("clone"), &id, myerrors.ErrInvalidStandardSource},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateCreateSource(tt.mode, tt.from)
			if tt.wantErr == nil && err != nil {
				t.Fatalf("expected no error, got %v", err)
			}
			if tt.wantErr != nil && !errors.Is(err, tt.wantErr) {
				t.Fatalf("expected %v, got %v", tt.wantErr, err)
			}
		})
	}
}

func TestNumericRoundTrip(t *testing.T) {
	n, err := ToNumeric(12.345)
	if err != nil {
		t.Fatalf("converting to numeric: %v", err)
	}
	got := NumericToFloat(n)
	if got == nil {
		t.Fatal("expected a value, got nil")
	}
	if *got != 12.345 {
		t.Fatalf("expected 12.345, got %v", *got)
	}
}

func TestNumericToFloat_InvalidIsNil(t *testing.T) {
	if got := NumericToFloat(pgtype.Numeric{}); got != nil {
		t.Fatalf("expected nil for an invalid numeric, got %v", *got)
	}
}
```

Add `"github.com/jackc/pgx/v5/pgtype"` to the test imports.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && go test ./internal/standard/ -v`
Expected: FAIL — package does not compile, `validateStandardName` and friends undefined.

- [ ] **Step 3: Write model.go**

```go
package standard

import (
	"time"

	"github.com/google/uuid"
)

type SourceMode string

const (
	SourceEmpty SourceMode = "empty"
	SourceCopy  SourceMode = "copy"
	SourceShare SourceMode = "share"
)

type StandardModel struct {
	ID             uuid.UUID
	PartnerBrandID uuid.UUID
	PmsSetID       uuid.UUID
	Name           string
	CreatedBy      uuid.UUID
	UpdatedBy      uuid.UUID
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

type SharingBrandModel struct {
	BrandID   uuid.UUID
	BrandName string
}

type StandardWithSharingModel struct {
	StandardModel
	SharedWith []SharingBrandModel
}

// Pms is nil when no value is recorded for that cultivar, which the client
// renders as an empty, editable field rather than a zero.
type PmsValueModel struct {
	CultivarID   uuid.UUID
	CultivarName string
	Pms          *float64
}

type StandardWithPmsModel struct {
	ID   uuid.UUID
	Name string
	Pms  map[uuid.UUID]float64
}
```

- [ ] **Step 4: Write dto.go**

```go
package standard

import (
	"time"

	"github.com/google/uuid"
)

type CreateStandardRequest struct {
	Name           string     `json:"name"`
	Source         string     `json:"source"`
	FromStandardID *uuid.UUID `json:"from_standard_id"`
}

type UpdateStandardRequest struct {
	Name   *string `json:"name"`
	Detach *bool   `json:"detach"`
}

type SetPmsRequest struct {
	Pms float64 `json:"pms"`
}

type SharingBrandResponse struct {
	BrandID   uuid.UUID `json:"brand_id"`
	BrandName string    `json:"brand_name"`
}

type StandardResponse struct {
	ID             uuid.UUID              `json:"id"`
	PartnerBrandID uuid.UUID              `json:"partner_brand_id"`
	Name           string                 `json:"name"`
	SharedWith     []SharingBrandResponse `json:"shared_with"`
	CreatedAt      time.Time              `json:"created_at"`
	UpdatedAt      time.Time              `json:"updated_at"`
}

type PmsValueResponse struct {
	CultivarID   uuid.UUID `json:"cultivar_id"`
	CultivarName string    `json:"cultivar_name"`
	Pms          *float64  `json:"pms"`
}

type StandardWithPmsResponse struct {
	ID   uuid.UUID            `json:"id"`
	Name string               `json:"name"`
	Pms  map[string]float64   `json:"pms"`
}
```

`pms_set_id` is deliberately absent from every response — the admin never sees the concept, and exposing it would invite a client to key sharing off it.

- [ ] **Step 5: Write mapper.go**

```go
package standard

import (
	"fmt"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func validateStandardName(name string) error {
	if strings.TrimSpace(name) == "" {
		return myerrors.ErrStandardNameRequired
	}
	return nil
}

func validateCreateSource(mode SourceMode, from *uuid.UUID) error {
	switch mode {
	case SourceEmpty:
		return nil
	case SourceCopy, SourceShare:
		if from == nil {
			return myerrors.ErrSourceStandardRequired
		}
		return nil
	default:
		return myerrors.ErrInvalidStandardSource
	}
}

// ToNumeric goes through the decimal string form rather than a float scan so
// the stored value matches what the admin typed at NUMERIC(10,3).
func ToNumeric(v float64) (pgtype.Numeric, error) {
	var n pgtype.Numeric
	if err := n.Scan(fmt.Sprintf("%.3f", v)); err != nil {
		return pgtype.Numeric{}, fmt.Errorf("converting %v to numeric: %w", v, err)
	}
	return n, nil
}

func NumericToFloat(n pgtype.Numeric) *float64 {
	if !n.Valid {
		return nil
	}
	f, err := n.Float64Value()
	if err != nil || !f.Valid {
		return nil
	}
	return &f.Float64
}

func FromDB(s sqlc.BrandStandard) StandardModel {
	return StandardModel{
		ID:             s.ID,
		PartnerBrandID: s.PartnerBrandID,
		PmsSetID:       s.PmsSetID,
		Name:           s.Name,
		CreatedBy:      s.CreatedBy,
		UpdatedBy:      s.UpdatedBy,
		CreatedAt:      s.CreatedAt,
		UpdatedAt:      s.UpdatedAt,
	}
}

func ToStandardResponse(m StandardWithSharingModel) StandardResponse {
	shared := make([]SharingBrandResponse, 0, len(m.SharedWith))
	for _, b := range m.SharedWith {
		shared = append(shared, SharingBrandResponse{BrandID: b.BrandID, BrandName: b.BrandName})
	}
	return StandardResponse{
		ID:             m.ID,
		PartnerBrandID: m.PartnerBrandID,
		Name:           m.Name,
		SharedWith:     shared,
		CreatedAt:      m.CreatedAt,
		UpdatedAt:      m.UpdatedAt,
	}
}

func ToPmsValueResponses(values []PmsValueModel) []PmsValueResponse {
	out := make([]PmsValueResponse, 0, len(values))
	for _, v := range values {
		out = append(out, PmsValueResponse{
			CultivarID:   v.CultivarID,
			CultivarName: v.CultivarName,
			Pms:          v.Pms,
		})
	}
	return out
}

func ToStandardWithPmsResponses(models []StandardWithPmsModel) []StandardWithPmsResponse {
	out := make([]StandardWithPmsResponse, 0, len(models))
	for _, m := range models {
		pms := make(map[string]float64, len(m.Pms))
		for cultivarID, v := range m.Pms {
			pms[cultivarID.String()] = v
		}
		out = append(out, StandardWithPmsResponse{ID: m.ID, Name: m.Name, Pms: pms})
	}
	return out
}
```

- [ ] **Step 6: Add the error values**

In `api/internal/my_errors/errors.go`, add alongside the existing cultivar errors:

```go
ErrStandardNotFound       = errors.New("standard not found")
ErrStandardNameRequired   = errors.New("standard name is required")
ErrStandardNameUnavailable = errors.New("a standard with this name already exists for this brand")
ErrSourceStandardRequired = errors.New("a source standard is required for copy and share")
ErrSourceStandardNotFound = errors.New("source standard not found")
ErrInvalidStandardSource  = errors.New("invalid standard source mode")
ErrPmsNotPositive         = errors.New("pms must be greater than zero")
```

In the same file's `HTTPStatus` switch:

```go
case errors.Is(err, ErrStandardNotFound), errors.Is(err, ErrSourceStandardNotFound):
	return http.StatusNotFound
case errors.Is(err, ErrStandardNameUnavailable):
	return http.StatusConflict
case errors.Is(err, ErrStandardNameRequired),
	errors.Is(err, ErrSourceStandardRequired),
	errors.Is(err, ErrInvalidStandardSource),
	errors.Is(err, ErrPmsNotPositive):
	return http.StatusBadRequest
```

Match the surrounding switch's exact formatting — read the file before editing.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `cd api && go test ./internal/standard/ ./internal/my_errors/ -v`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add api/internal/standard/ api/internal/my_errors/
git commit -m "feat(api): add standard domain models, DTOs and validators"
```

---

### Task 3: Standard service

**Files:**
- Modify: `api/internal/standard/service.go` (create)

**Interfaces:**
- Consumes: Task 2's models and mappers, Task 1's sqlc methods, `helpers.PGXTransactor`, `sse.EventService`.
- Produces:
  - `func NewStandardService(db helpers.PGXTransactor, q sqlc.Querier, e *sse.EventService) *StandardService`
  - `CreateStandard(ctx, brandID uuid.UUID, name string, mode SourceMode, from *uuid.UUID, actorID uuid.UUID) (StandardModel, error)`
  - `ListStandardsForBrand(ctx, brandID uuid.UUID) ([]StandardWithSharingModel, error)`
  - `UpdateStandard(ctx, standardID uuid.UUID, name *string, detach bool, actorID uuid.UUID) (StandardModel, error)`
  - `DeleteStandard(ctx, standardID, actorID uuid.UUID) error`
  - `ListPmsValues(ctx, standardID uuid.UUID) ([]PmsValueModel, error)`
  - `SetPmsValue(ctx, standardID, cultivarID uuid.UUID, pms float64, actorID uuid.UUID) error`
  - `ClearPmsValue(ctx, standardID, cultivarID, actorID uuid.UUID) error`
  - `ListStandardsWithPmsForBrand(ctx, brandID uuid.UUID) ([]StandardWithPmsModel, error)`

- [ ] **Step 1: Write the service**

Follow `internal/cultivar/service.go` exactly for transaction and event shape. Every mutating method uses entity `"brand_standards"`.

```go
package standard

import (
	"context"
	"errors"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/sse"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const eventEntity = "brand_standards"

type StandardService struct {
	db helpers.PGXTransactor
	q  sqlc.Querier
	e  *sse.EventService
}

func NewStandardService(db helpers.PGXTransactor, q sqlc.Querier, e *sse.EventService) *StandardService {
	return &StandardService{db: db, q: q, e: e}
}

func (s *StandardService) CreateStandard(
	ctx context.Context,
	brandID uuid.UUID,
	name string,
	mode SourceMode,
	from *uuid.UUID,
	actorID uuid.UUID,
) (StandardModel, error) {
	if err := validateStandardName(name); err != nil {
		return StandardModel{}, err
	}
	if err := validateCreateSource(mode, from); err != nil {
		return StandardModel{}, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return StandardModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	var pmsSetID uuid.UUID
	switch mode {
	case SourceShare:
		source, err := qtx.GetBrandStandardByID(ctx, *from)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return StandardModel{}, myerrors.ErrSourceStandardNotFound
			}
			return StandardModel{}, fmt.Errorf("getting source standard: %w", err)
		}
		pmsSetID = source.PmsSetID

	case SourceCopy:
		source, err := qtx.GetBrandStandardByID(ctx, *from)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return StandardModel{}, myerrors.ErrSourceStandardNotFound
			}
			return StandardModel{}, fmt.Errorf("getting source standard: %w", err)
		}
		set, err := qtx.CreatePmsSet(ctx, actorID)
		if err != nil {
			return StandardModel{}, fmt.Errorf("creating pms set: %w", err)
		}
		if err := qtx.CopyPmsSetValues(ctx, sqlc.CopyPmsSetValuesParams{
			PmsSetID:   set.ID,
			PmsSetID_2: source.PmsSetID,
		}); err != nil {
			return StandardModel{}, fmt.Errorf("copying pms values: %w", err)
		}
		pmsSetID = set.ID

	default:
		set, err := qtx.CreatePmsSet(ctx, actorID)
		if err != nil {
			return StandardModel{}, fmt.Errorf("creating pms set: %w", err)
		}
		pmsSetID = set.ID
	}

	created, err := qtx.CreateBrandStandard(ctx, sqlc.CreateBrandStandardParams{
		PartnerBrandID: brandID,
		PmsSetID:       pmsSetID,
		Name:           name,
		CreatedBy:      actorID,
	})
	if err != nil {
		if helpers.IsUniqueViolation(err) {
			return StandardModel{}, myerrors.ErrStandardNameUnavailable
		}
		return StandardModel{}, fmt.Errorf("creating standard: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_created",
		Entity:    eventEntity,
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDB(created), fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return StandardModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDB(created), nil
}
```

`UpdateStandard` applies rename and detach in one transaction. Detach on an unshared standard is a no-op, so the client never has to check first:

```go
func (s *StandardService) UpdateStandard(
	ctx context.Context,
	standardID uuid.UUID,
	name *string,
	detach bool,
	actorID uuid.UUID,
) (StandardModel, error) {
	if name != nil {
		if err := validateStandardName(*name); err != nil {
			return StandardModel{}, err
		}
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return StandardModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return StandardModel{}, myerrors.ErrStandardNotFound
		}
		return StandardModel{}, fmt.Errorf("getting standard: %w", err)
	}

	current := existing

	if detach {
		count, err := qtx.CountStandardsByPmsSet(ctx, existing.PmsSetID)
		if err != nil {
			return StandardModel{}, fmt.Errorf("counting standards on set: %w", err)
		}
		// Only fork when someone else is actually on this set; detaching an
		// unshared standard would otherwise orphan its old set for nothing.
		if count > 1 {
			set, err := qtx.CreatePmsSet(ctx, actorID)
			if err != nil {
				return StandardModel{}, fmt.Errorf("creating pms set: %w", err)
			}
			if err := qtx.CopyPmsSetValues(ctx, sqlc.CopyPmsSetValuesParams{
				PmsSetID:   set.ID,
				PmsSetID_2: existing.PmsSetID,
			}); err != nil {
				return StandardModel{}, fmt.Errorf("copying pms values: %w", err)
			}
			current, err = qtx.UpdateBrandStandardPmsSet(ctx, sqlc.UpdateBrandStandardPmsSetParams{
				ID:        standardID,
				PmsSetID:  set.ID,
				UpdatedBy: actorID,
			})
			if err != nil {
				return StandardModel{}, fmt.Errorf("detaching standard: %w", err)
			}
		}
	}

	if name != nil {
		current, err = qtx.UpdateBrandStandardName(ctx, sqlc.UpdateBrandStandardNameParams{
			ID:        standardID,
			Name:      *name,
			UpdatedBy: actorID,
		})
		if err != nil {
			if helpers.IsUniqueViolation(err) {
				return StandardModel{}, myerrors.ErrStandardNameUnavailable
			}
			return StandardModel{}, fmt.Errorf("renaming standard: %w", err)
		}
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_updated",
		Entity:    eventEntity,
		CreatedBy: actorID,
	})
	if err != nil {
		return FromDB(current), fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return StandardModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromDB(current), nil
}
```

`DeleteStandard` drops the set only when nothing else references it:

```go
func (s *StandardService) DeleteStandard(ctx context.Context, standardID, actorID uuid.UUID) error {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	existing, err := qtx.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrStandardNotFound
		}
		return fmt.Errorf("getting standard: %w", err)
	}

	if err := qtx.DeleteBrandStandard(ctx, standardID); err != nil {
		return fmt.Errorf("deleting standard: %w", err)
	}

	remaining, err := qtx.CountStandardsByPmsSet(ctx, existing.PmsSetID)
	if err != nil {
		return fmt.Errorf("counting standards on set: %w", err)
	}
	// A set nothing points at is unreachable: the admin UI never lists sets,
	// so leaving it would accumulate invisible rows forever.
	if remaining == 0 {
		if err := qtx.DeletePmsSet(ctx, existing.PmsSetID); err != nil {
			return fmt.Errorf("deleting orphaned pms set: %w", err)
		}
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_deleted",
		Entity:    eventEntity,
		CreatedBy: actorID,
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
```

The read and PMS-write methods:

```go
func (s *StandardService) ListStandardsForBrand(
	ctx context.Context,
	brandID uuid.UUID,
) ([]StandardWithSharingModel, error) {
	rows, err := s.q.ListBrandStandardsByBrand(ctx, brandID)
	if err != nil {
		return nil, fmt.Errorf("listing standards: %w", err)
	}

	out := make([]StandardWithSharingModel, 0, len(rows))
	for _, r := range rows {
		sharing, err := s.q.ListSharingBrands(ctx, sqlc.ListSharingBrandsParams{
			PmsSetID: r.PmsSetID,
			ID:       r.ID,
		})
		if err != nil {
			return nil, fmt.Errorf("listing sharing brands: %w", err)
		}
		shared := make([]SharingBrandModel, 0, len(sharing))
		for _, b := range sharing {
			shared = append(shared, SharingBrandModel{BrandID: b.ID, BrandName: b.Name})
		}
		out = append(out, StandardWithSharingModel{StandardModel: FromDB(r), SharedWith: shared})
	}
	return out, nil
}

func (s *StandardService) ListPmsValues(
	ctx context.Context,
	standardID uuid.UUID,
) ([]PmsValueModel, error) {
	std, err := s.q.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, myerrors.ErrStandardNotFound
		}
		return nil, fmt.Errorf("getting standard: %w", err)
	}

	rows, err := s.q.ListPmsValuesByStandard(ctx, std.PmsSetID)
	if err != nil {
		return nil, fmt.Errorf("listing pms values: %w", err)
	}

	out := make([]PmsValueModel, 0, len(rows))
	for _, r := range rows {
		out = append(out, PmsValueModel{
			CultivarID:   r.CultivarID,
			CultivarName: r.CultivarName,
			Pms:          NumericToFloat(r.Pms),
		})
	}
	return out, nil
}

func (s *StandardService) SetPmsValue(
	ctx context.Context,
	standardID, cultivarID uuid.UUID,
	pms float64,
	actorID uuid.UUID,
) error {
	if pms <= 0 {
		return myerrors.ErrPmsNotPositive
	}

	numeric, err := ToNumeric(pms)
	if err != nil {
		return err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	std, err := qtx.GetBrandStandardByID(ctx, standardID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return myerrors.ErrStandardNotFound
		}
		return fmt.Errorf("getting standard: %w", err)
	}

	if err := qtx.UpsertPmsValue(ctx, sqlc.UpsertPmsValueParams{
		PmsSetID:   std.PmsSetID,
		CultivarID: cultivarID,
		Pms:        numeric,
	}); err != nil {
		return fmt.Errorf("setting pms value: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "standard_pms_updated",
		Entity:    eventEntity,
		CreatedBy: actorID,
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
```

`ClearPmsValue` is identical to `SetPmsValue` minus the positivity check and numeric conversion, calling `qtx.DeletePmsValue` with `sqlc.DeletePmsValueParams{PmsSetID: std.PmsSetID, CultivarID: cultivarID}` and event type `"standard_pms_cleared"`.

`ListStandardsWithPmsForBrand` folds the flat join rows into one model per standard:

```go
func (s *StandardService) ListStandardsWithPmsForBrand(
	ctx context.Context,
	brandID uuid.UUID,
) ([]StandardWithPmsModel, error) {
	rows, err := s.q.ListStandardsWithPmsByBrand(ctx, brandID)
	if err != nil {
		return nil, fmt.Errorf("listing standards with pms: %w", err)
	}

	order := make([]uuid.UUID, 0)
	byID := make(map[uuid.UUID]*StandardWithPmsModel)

	for _, r := range rows {
		m, ok := byID[r.StandardID]
		if !ok {
			m = &StandardWithPmsModel{
				ID:   r.StandardID,
				Name: r.StandardName,
				Pms:  make(map[uuid.UUID]float64),
			}
			byID[r.StandardID] = m
			order = append(order, r.StandardID)
		}
		// LEFT JOIN: a standard with no recorded values yields one row with a
		// null cultivar_id, which must not become a map entry.
		if r.CultivarID != nil {
			if v := NumericToFloat(r.Pms); v != nil {
				m.Pms[*r.CultivarID] = *v
			}
		}
	}

	out := make([]StandardWithPmsModel, 0, len(order))
	for _, id := range order {
		out = append(out, *byID[id])
	}
	return out, nil
}
```

- [ ] **Step 2: Verify it compiles and existing tests still pass**

Run: `cd api && go build ./... && go test ./internal/standard/ -v`
Expected: build succeeds, validator tests still PASS.

If sqlc named a generated param differently (for example `PmsSetID_2` on `CopyPmsSetValues`, or `Column1` for a positional argument), read `internal/db/sqlc/standards.sql.go` and use the generated names — do not rename the query to force a name.

- [ ] **Step 3: Commit**

```bash
git add api/internal/standard/service.go
git commit -m "feat(api): add standard service with copy, share and detach"
```

---

### Task 4: Handlers and routes

**Files:**
- Create: `api/internal/standard/handler.go`
- Modify: `api/internal/server/routes.go`

**Interfaces:**
- Consumes: Task 3's service.
- Produces: `NewStandardHandler(*StandardService) *StandardHandler` with methods `ListForBrand`, `Create`, `Update`, `Delete`, `ListPms`, `SetPms`, `ClearPms`, `ListForSession`.

- [ ] **Step 1: Write the handler**

Read `internal/cultivar/handler.go` first and mirror its request decoding, actor extraction and error response helpers exactly. The one new shape is `ListForSession`, which reads the brand from the session rather than the path:

```go
func (h *StandardHandler) ListForSession(w http.ResponseWriter, r *http.Request) {
	// The brand comes from the authenticated session, never the URL: a brand
	// must not be able to read another brand's standards by guessing an id.
	brandID, err := helpers.BrandIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, err)
		return
	}

	standards, err := h.service.ListStandardsWithPmsForBrand(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardWithPmsResponses(standards))
}
```

Use whatever the codebase actually calls these helpers — check how `partner_brands/auth` reads the brand subject from context and how other handlers write errors, and match. Do not invent new helper names.

- [ ] **Step 2: Wire the routes**

In `api/internal/server/routes.go`, alongside the existing service and handler construction:

```go
standardService := standard.NewStandardService(s.pool, s.queries, eventService)
standardHandler := standard.NewStandardHandler(standardService)
```

And with the other route registrations:

```go
// Standards (staff-managed, per partner brand)
handle("GET    "+api+"/partner-brands/{id}/standards", staffOnly(standardHandler.ListForBrand))
handle("POST   "+api+"/partner-brands/{id}/standards", staffOnly(standardHandler.Create))
handle("PATCH  "+api+"/standards/{id}", staffOnly(standardHandler.Update))
handle("DELETE "+api+"/standards/{id}", staffOnly(standardHandler.Delete))
handle("GET    "+api+"/standards/{id}/pms", staffOnly(standardHandler.ListPms))
handle("PUT    "+api+"/standards/{id}/pms/{cultivarId}", staffOnly(standardHandler.SetPms))
handle("DELETE "+api+"/standards/{id}/pms/{cultivarId}", staffOnly(standardHandler.ClearPms))

// Standards for the logged-in brand session (customer app)
handle("GET    "+api+"/standards", brandOnly(standardHandler.ListForSession))
```

`GET /standards` must be `brandOnly`, not `protected`: it derives the brand from the session, so a staff session has no brand to resolve.

- [ ] **Step 3: Verify**

Run: `cd api && gofmt -l . && go vet ./... && go build ./... && go test -race ./...`
Expected: gofmt prints nothing, everything passes.

- [ ] **Step 4: Commit**

```bash
git add api/internal/standard/handler.go api/internal/server/routes.go
git commit -m "feat(api): expose standard endpoints for staff and brand sessions"
```

---

### Task 5: Bump the API major version

> **Reduced during plan review:** this task originally also stripped PMS
> fields from the cultivar domain. That step moved to Task 1 (its new
> Steps 5-6) to fix a plan-ordering bug — Tasks 2-4's own `go build ./...`
> verification steps couldn't have passed with the cultivar domain broken
> in between. See the note at Task 1 Step 4.

**Files:**
- Modify: `VERSION` via `./bump-version.sh major`

**Interfaces:**
- Consumes: Task 1's stripped cultivar domain (no PMS parameters).
- Produces: nothing new — a version bump only.

- [ ] **Step 1: Bump the API major version**

```bash
cd /home/samuel/code/sator && ./bump-version.sh major && cat VERSION
```
Expected: major incremented, and `api/VERSION`, `app/VERSION`, `admin/VERSION` updated to match. This changes the route prefix to the new `/api/v{major}`, which is why both frontends must ship together.

- [ ] **Step 2: Verify**

Run: `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`
Expected: all pass.

- [ ] **Step 3: Commit**

```bash
git add VERSION api/VERSION app/VERSION admin/VERSION
git commit -m "feat(api)!: bump API major version for the brand-standards change"
```

---

### Task 6: Integration coverage

**Files:**
- Modify: `api/internal/server/integration_test.go`

**Interfaces:**
- Consumes: everything above, over real HTTP against a real postgres.
- Produces: no production code.

- [ ] **Step 1: Write the failing integration tests**

Read the existing file first for its helper style (`newTestEnv`, cookie-jar login, JSON helpers) and reuse it rather than writing new plumbing. Also update the existing cultivar fixtures in this file, which still post `pms_golden`/`pms_podium` — those requests must lose those fields or the tests will fail for the wrong reason.

Cover exactly these, one test function each:

1. **Share links, copy diverges.** Create standard A for brand 1 with a PMS value. Create standard B for brand 2 with `source: "share"` from A; assert B reads A's value. Update A's value; assert B changed. Create standard C for brand 3 with `source: "copy"` from A; update A again; assert C did *not* change.
2. **Rename is private.** With A and B sharing, rename A. Assert B's name is unchanged and both still report each other in `shared_with`.
3. **Detach forks.** With A and B sharing, `PATCH` B with `{"name": "Tratada", "detach": true}`. Assert B's name changed, `shared_with` is now empty for both, and a subsequent edit to A leaves B untouched.
4. **Detach on an unshared standard is a no-op.** `PATCH` a lone standard with `detach: true`; assert 200 and that its values survive.
5. **Duplicate name within a brand is 409**, and the same name under a different brand is 201.
6. **Deleting a standard keeps a shared set alive.** With A and B sharing, delete A; assert B still returns its values.
7. **Deleting a partner brand leaves other brands' shared standards working.**
8. **`GET /standards` is brand-scoped.** Log in as brand 1's code; assert the response contains only brand 1's standards.

- [ ] **Step 2: Run them and watch them fail**

```bash
cd /home/samuel/code/sator && ./run up -d
for i in $(seq 1 60); do curl -sf http://localhost:8080/health >/dev/null 2>&1 && break; sleep 1; done
cd api && go test -tags integration ./internal/server/ -run TestStandard -v
```
Expected: FAIL. Then `cd /home/samuel/code/sator && ./run down`.

- [ ] **Step 3: Fix whatever they catch**

These tests exercise the paths where a wrong `pms_set_id` silently corrupts another brand's data. If one fails, the bug is in Task 3's service, not the test.

- [ ] **Step 4: Run them until they pass, then tear down**

```bash
cd /home/samuel/code/sator && ./run up -d
for i in $(seq 1 60); do curl -sf http://localhost:8080/health >/dev/null 2>&1 && break; sleep 1; done
cd api && go test -tags integration ./internal/server/ -v
cd /home/samuel/code/sator && ./run down
```
Expected: PASS, and `./run down` reports services stopped.

- [ ] **Step 5: Commit**

```bash
git add api/internal/server/integration_test.go
git commit -m "test(api): cover standard sharing, copying and detaching"
```

---

### Task 7: Admin — types and API client

**Files:**
- Create: `admin/src/features/standards/types/standards.ts`, `admin/src/features/standards/api/standards.ts`, `admin/src/features/standards/index.ts`

**Interfaces:**
- Consumes: Task 4's endpoints.
- Produces:
  - `StandardResponse{id, partner_brand_id, name, shared_with: SharingBrand[], created_at, updated_at}`
  - `SharingBrand{brand_id, brand_name}`
  - `PmsValueResponse{cultivar_id, cultivar_name, pms: number | null}`
  - `getStandards(brandId)`, `createStandard(brandId, body)`, `updateStandard(id, body)`, `deleteStandard(id)`, `getPmsValues(standardId)`, `setPmsValue(standardId, cultivarId, pms)`, `clearPmsValue(standardId, cultivarId)`

- [ ] **Step 1: Write the types**

```ts
export interface SharingBrand {
  brand_id: string;
  brand_name: string;
}

export interface StandardResponse {
  id: string;
  partner_brand_id: string;
  name: string;
  shared_with: SharingBrand[];
  created_at: string;
  updated_at: string;
}

export type StandardSource = "empty" | "copy" | "share";

export interface StandardCreateRequest {
  name: string;
  source: StandardSource;
  from_standard_id?: string;
}

export interface StandardUpdateRequest {
  name?: string;
  detach?: boolean;
}

export interface PmsValueResponse {
  cultivar_id: string;
  cultivar_name: string;
  pms: number | null;
}
```

- [ ] **Step 2: Write the API client**

Mirror `admin/src/features/cultivars/api/cultivars.ts` exactly — `API_BASE`, `fetchWithRefresh`, one exported function per endpoint.

```ts
import { API_BASE } from "@/lib/api";
import { fetchWithRefresh } from "@/features/auth";
import type {
  StandardResponse,
  StandardCreateRequest,
  StandardUpdateRequest,
  PmsValueResponse,
} from "@/features/standards";

export async function getStandards(brandId: string): Promise<StandardResponse[]> {
  return fetchWithRefresh<StandardResponse[]>(`${API_BASE}/partner-brands/${brandId}/standards`, "GET");
}

export async function createStandard(brandId: string, data: StandardCreateRequest): Promise<StandardResponse> {
  return fetchWithRefresh<StandardResponse>(`${API_BASE}/partner-brands/${brandId}/standards`, "POST", data);
}

export async function updateStandard(id: string, data: StandardUpdateRequest): Promise<StandardResponse> {
  return fetchWithRefresh<StandardResponse>(`${API_BASE}/standards/${id}`, "PATCH", data);
}

export async function deleteStandard(id: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/standards/${id}`, "DELETE");
}

export async function getPmsValues(standardId: string): Promise<PmsValueResponse[]> {
  return fetchWithRefresh<PmsValueResponse[]>(`${API_BASE}/standards/${standardId}/pms`, "GET");
}

export async function setPmsValue(standardId: string, cultivarId: string, pms: number): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/standards/${standardId}/pms/${cultivarId}`, "PUT", { pms });
}

export async function clearPmsValue(standardId: string, cultivarId: string): Promise<void> {
  return fetchWithRefresh<void>(`${API_BASE}/standards/${standardId}/pms/${cultivarId}`, "DELETE");
}
```

- [ ] **Step 3: Write the barrel**

`admin/src/features/standards/index.ts` re-exports the types and API functions, matching the shape of `admin/src/features/cultivars/index.ts`.

- [ ] **Step 4: Verify**

Run: `cd admin && npx tsc -b --noEmit && npm run lint`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add admin/src/features/standards/
git commit -m "feat(admin): add standards types and API client"
```

---

### Task 8: Admin — standards section, dialogs and PMS grid

**Files:**
- Create: `admin/src/features/standards/components/{StandardsSection,StandardDialog,RenameStandardDialog,PmsGrid}.tsx`
- Modify: the partner brand detail screen (find it under `admin/src/features/partners/components/`)
- Modify: `admin/src/i18n/translations/{en,es,pt}.ts`

**Interfaces:**
- Consumes: Task 7's API client and types.
- Produces: `<StandardsSection brandId={string} />` mounted on the brand detail screen.

- [ ] **Step 1: Add the i18n keys**

Add to all three locale files under a `standards` namespace. Portuguese is the source of truth; English and Spanish follow. Values below are the Portuguese ones:

```ts
standards: {
  sectionTitle: 'Padrões',
  empty: 'Esta marca ainda não tem padrões. Adicione ao menos um.',
  addButton: 'Adicionar padrão',
  nameLabel: 'Nome',
  sourceLabel: 'Valores de PMS',
  sourceEmpty: 'Começar vazio',
  sourceCopy: 'Copiar de outro padrão',
  sourceShare: 'Compartilhar com outro padrão',
  sourceStandardLabel: 'Padrão de origem',
  sharedBadge: 'Compartilhado com {{brands}}',
  sharedBanner: 'Estes valores são compartilhados com {{brands}}. Alterações afetam todas essas marcas.',
  makeIndependent: 'Tornar independente',
  renameTitle: 'Renomear padrão',
  renameSharedQuestion: 'Este padrão compartilha valores de PMS com {{brands}}. Manter o compartilhamento?',
  renameKeepSharing: 'Manter compartilhado',
  renameDetach: 'Tornar independente',
  deleteConfirm: 'Excluir este padrão? Os valores de PMS serão perdidos se nenhuma outra marca os usar.',
  pmsColumn: 'PMS',
  pmsUnset: 'Não informado',
  duplicateName: 'Já existe um padrão com este nome nesta marca.',
}
```

- [ ] **Step 2: Build StandardsSection**

Lists the brand's standards, each row showing the name, the shared-with badge when `shared_with.length > 0`, and actions to open the PMS grid, rename, or delete. Renders the empty-state prompt when the list is empty. Follow the Chakra 3 patterns already used in the partners feature — read a neighbouring component before writing.

- [ ] **Step 3: Build StandardDialog (create)**

Name field plus a source selector with the three options. When source is `copy` or `share`, show a picker of existing standards across all brands, each labelled `name — brand name`, because names repeat and the name alone is not selectable. Submit calls `createStandard`. On 409, show `standards.duplicateName` against the name field rather than a generic toast.

- [ ] **Step 4: Build RenameStandardDialog**

For an unshared standard, a plain name field. For a shared one, the name field plus the `renameSharedQuestion` choice with two buttons; **keep sharing is the default and primary action**. Keep-sharing sends `{name}`; make-independent sends `{name, detach: true}` — one request either way.

- [ ] **Step 5: Build PmsGrid**

Loads `getPmsValues(standardId)` and renders the cultivar list with a single editable PMS column. Reuse the client-side search and pagination approach from `admin/src/features/cultivars/components/CultivarsTable.tsx:32-43` — filter by name into `filtered`, slice by `PAGE_SIZE`. The endpoint is unpaginated, matching `ListCultivars`.

Blank input clears the value via `clearPmsValue`; a positive number saves via `setPmsValue`. Show `pmsUnset` styling for null. When the standard is shared, render `sharedBanner` above the grid with the brand names and a **Make independent** button that sends `{detach: true}`.

- [ ] **Step 6: Mount it**

Render `<StandardsSection brandId={brand.id} />` on the partner brand detail screen.

- [ ] **Step 7: Wire SSE**

In the provider that owns this data, re-fetch when `lastEvent.entity === "brand_standards"`, following `admin/src/features/partners/context/PartnersProvider.tsx:79-83`. The literal must match `eventEntity` in the Go service exactly.

- [ ] **Step 8: Verify**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint`
Expected: pass.

- [ ] **Step 9: Commit**

```bash
git add admin/src/features/standards/ admin/src/features/partners/ admin/src/i18n/
git commit -m "feat(admin): manage brand standards and PMS values from the brand page"
```

---

### Task 8b (addendum): Admin — move standards CRUD to a dedicated Standards page

> **Why this exists:** Task 8 mounted `StandardsSection` on the partner
> brand detail screen because that was the only brand-detail surface that
> existed at the time — a `PartnerBrandFormDialog` edit dialog reached from
> the Partners screen. Since then, separate work unrelated to this plan
> added a top-level Brands nav page (`BrandsGrid.tsx`, route `/brands`)
> with its own card grid and a partner-filter mechanism
> (`/brands?partner=<id>`, read via `useSearchParams` in `BrandsGrid`,
> written via `navigate()` from an icon button on each partner card in
> `PartnersGrid.tsx` — see `PartnersGrid.tsx` around its actions `HStack`,
> the `onClick={() => navigate(\`/brands?partner=${partner.id}\`)}` icon
> button). Burying full standards CRUD (list, add, rename, delete, PMS
> grid, sharing) inside a small edit-dialog no longer fits now that brands
> have a real page of their own; it belongs on an equally first-class
> Standards page, reached the same way brands are reached from partners.

**Files:**
- Create: `admin/src/features/standards/components/StandardsPage.tsx`
- Modify: `admin/src/constants/navigation.ts`
- Modify: `admin/src/App.tsx`
- Modify: `admin/src/features/partners/components/PartnerBrandFormDialog.tsx`
- Modify: `admin/src/features/partners/components/BrandsGrid.tsx`
- Modify: `admin/src/features/standards/index.ts`
- Modify: `admin/src/i18n/translations/{en,es,pt}.ts`

**Interfaces:**
- Consumes: Task 8's `StandardsSection` (reused as-is, not rewritten), `usePartners()`'s `allBrands`/`partners` (already loaded globally per `PartnersProvider`, same data `BrandsGrid` reads).
- Produces: `<StandardsPage />` mounted at route `/standards`; a `brand` query param it reads via `useSearchParams`, matching exactly how `BrandsGrid` already reads its `partner` query param.

- [ ] **Step 1: Build StandardsPage**

Read `BrandsGrid.tsx` first — this page's filter mechanism must match it exactly, not just resemble it: a `useSearchParams`-backed `brand` param (`searchParams.get("brand")`), a `NativeSelect` populated from `allBrands` (label each option `${brand.name} — ${partner.name}` since brand names are not globally unique, using the same `partnersById` map pattern `BrandsGrid` builds), and `setSearchParams({ brand: id })` when the admin changes the picker (mirroring `BrandsGrid`'s `setPartnerFilter`). No brand selected renders an empty-state prompt (new i18n key, e.g. `standards.selectBrandPrompt`) instead of any list. A brand selected renders the existing `<StandardsSection brandId={selectedBrandId} />` unmodified — do not change `StandardsSection`'s own internals, this task only changes where it's mounted and how the brand id reaches it.

- [ ] **Step 2: Wire the route and nav item**

`admin/src/constants/navigation.ts`: add `{ labelKey: "nav.standards", path: "/standards", icon: <pick an unused lucide/md icon distinct from LuTags (Brands) and MdOutlineGrass (Cultivars)>, section: "management" }`, placed after the Brands entry.

`admin/src/App.tsx`: add `<Route path="/standards" element={<StandardsPage />} />` alongside the existing routes, importing `StandardsPage` from `@/features/standards`.

- [ ] **Step 3: Link from the brand card**

In `BrandsGrid.tsx`'s per-brand card actions `HStack` (currently edit + delete icon buttons), add one more `IconButton` before them, following `PartnersGrid.tsx`'s brands-link button exactly: same size/variant/hover treatment, `onClick={() => navigate(\`/standards?brand=${brand.id}\`)}`, a new `aria-label` i18n key. Import and call `useNavigate` in `BrandsGrid.tsx` if it doesn't already.

- [ ] **Step 4: Unmount from the edit dialog**

Remove the `<StandardsSection brandId={brand.id} />` mount (and now-unused import) from `PartnerBrandFormDialog.tsx`. Leave the rest of that dialog (brand fields, logo, BRS toggles) untouched — this task only removes the standards mount, it does not restructure the dialog further.

- [ ] **Step 5: i18n**

Add `nav.standards` and the new keys from Steps 1 and 3 to all three of `en.ts`, `es.ts`, `pt.ts`, Portuguese first. Do not touch the existing `standards.*` namespace from Task 8 — this task only adds page-chrome strings, not standard-CRUD strings.

- [ ] **Step 6: Verify**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: pass. Existing `StandardsSection`/dialog/PmsGrid tests should need no changes since that component isn't touched; `PartnerBrandFormDialog` tests may need updating for the removed mount — check its existing test file and update assertions that reference the standards section there, rather than deleting coverage.

- [ ] **Step 7: Commit**

```bash
git add admin/src/features/standards/ admin/src/features/partners/ admin/src/constants/ admin/src/App.tsx admin/src/i18n/
git commit -m "refactor(admin): move standards CRUD to a dedicated, brand-filterable page"
```

---

### Task 9: Admin — drop PMS from the cultivar UI

**Files:**
- Modify: `admin/src/features/cultivars/types/cultivars.ts` (pms fields currently ~24-25,35-36,42-43 — re-check, don't trust these)
- Modify: `admin/src/features/cultivars/components/CultivarDialog.tsx` (line numbers below are stale — the BRS-restricted-cultivars work added an `is_brs` checkbox with an info tooltip to this file after this plan was drafted, shifting everything; grep for `pms_podium`/`pms_golden`/`Pms` instead of trusting line numbers)
- Modify: `admin/src/features/cultivars/components/CultivarsTable.tsx` (same caveat)
- Modify: `admin/src/i18n/translations/{en,es,pt}.ts`

**Interfaces:**
- Consumes: Task 5's cultivar response, which no longer carries PMS.
- Produces: nothing new.

- [ ] **Step 1: Remove the fields and columns**

Drop `pms_golden`/`pms_podium` from the types, the two form inputs from the dialog, and the two table columns. Delete the now-unused `columnPmsPodium`, `columnPmsGolden`, `pmsPodiumLabel`, `pmsGoldenLabel` keys from all three locale files. Do this additively against the current file state: `CultivarDialog.tsx`'s `onSubmit` callback and `CultivarsTable.tsx`'s `handleSubmit` now also carry `is_brs: boolean` (unrelated BRS work, already shipped) — keep that field and its checkbox/tooltip UI untouched, remove only the PMS pieces.

- [ ] **Step 2: Verify**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: pass. TypeScript will flag any missed reference.

- [ ] **Step 3: Commit**

```bash
git add admin/src/features/cultivars/ admin/src/i18n/
git commit -m "refactor(admin): remove podium and golden PMS from the cultivar screens"
```

---

### Task 10: App — standards feature and offline store

**Files:**
- Create: `app/src/features/standards/{types,api,index}.ts`
- Modify: `app/src/lib/db/index.ts:9,18-35`
- Modify: `app/src/features/cultivars/types/cultivars.ts:6-7`

**Interfaces:**
- Consumes: `GET /standards` from Task 4.
- Produces:
  - `StandardWithPms{id: string; name: string; pms: Record<string, number>}`
  - `getStandards(): Promise<StandardWithPms[]>`
  - IndexedDB object store `standards`, keyPath `id`

- [ ] **Step 1: Bump DB_VERSION and add the store**

In `app/src/lib/db/index.ts`, change `DB_VERSION` from `4` to `5` (the BRS-restricted-cultivars work already took 3→4 for a `brs_brand` store — read the file's current value before editing, don't assume) and add inside `onupgradeneeded`, alongside the existing stores:

```ts
if (!db.objectStoreNames.contains("standards")) {
  db.createObjectStore("standards", { keyPath: "id" });
}
```

The guard matters: `onupgradeneeded` runs for users on any older version, and `createObjectStore` throws if the store already exists.

- [ ] **Step 2: Write the types and API**

```ts
export interface StandardWithPms {
  id: string;
  name: string;
  pms: Record<string, number>;
}
```

The API function mirrors the existing `app/src/features/cultivars/api` fetch idiom, and the sync path follows the cultivar one: read from IndexedDB first, render, then fetch and write back.

- [ ] **Step 3: Drop PMS from the cultivar type**

Remove `pms_podium`/`pms_golden` from `CultivarResponse`.

- [ ] **Step 4: Wire SSE**

Re-sync when `lastEvent.entity === "brand_standards"`, matching the existing provider pattern.

- [ ] **Step 5: Verify**

Run: `cd app && npx tsc -b --noEmit`
Expected: errors only in the calculator and PDF files, which Task 11 fixes.

- [ ] **Step 6: Commit**

```bash
git add app/src/features/standards/ app/src/lib/db/ app/src/features/cultivars/
git commit -m "feat(app): fetch and cache brand standards with their PMS values"
```

---

### Task 11: App — calculator and PDF

**Files:**
- Modify: `app/src/features/calculator/types/spvCalculator.ts:3`
- Modify: `app/src/features/calculator/utils/spvCalculations.ts:6-13`
- Modify: `app/src/features/calculator/components/SPVCalculator.tsx:94-98`
- Modify: `app/src/lib/pdf/pdf.ts` (podium/golden label logic currently at ~150-155 and ~264-266 — re-locate by content, not these numbers; the BRS-restricted-cultivars work reshaped this file after this plan was drafted, moving `WatermarkData` out to `app/src/lib/pdf/types.ts` and giving `buildPdfDocument` a new `watermarkFallbacks` parameter right after `watermarkData` — read the file's current state before editing, don't assume the plan's line numbers or signatures)
- Modify: `app/src/i18n/translations/{en,es,pt}.ts`
- Test: `app/src/features/calculator/utils/spvCalculations.test.ts`

**Interfaces:**
- Consumes: Task 10's `StandardWithPms`.
- Produces: `getPMS(cultivar: CultivarResponse, form: FormState, standards: StandardWithPms[]): number` — note the new third parameter; `standardLabel(form: FormState, standards: StandardWithPms[], t: TFunction): string` exported from `app/src/lib/pdf/`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, it, expect } from 'vitest';
import { getPMS } from './spvCalculations';
import type { StandardWithPms } from '@/features/standards';

const cultivarId = 'cultivar-1';
const standards: StandardWithPms[] = [
  { id: 'std-1', name: 'Revestida', pms: { [cultivarId]: 12.5 } },
  { id: 'std-2', name: 'Grafitada', pms: {} },
];
const cultivar = { id: cultivarId } as never;

describe('getPMS', () => {
  it('reads the recorded value for the selected standard', () => {
    const form = { cultivarStandard: 'std-1', customPMS: '' } as never;
    expect(getPMS(cultivar, form, standards)).toBe(12.5);
  });

  it('falls back to the typed value when the standard has no record', () => {
    const form = { cultivarStandard: 'std-2', customPMS: '9,5' } as never;
    expect(getPMS(cultivar, form, standards)).toBe(9.5);
  });

  it('still supports the explicit other option', () => {
    const form = { cultivarStandard: 'other', customPMS: '7' } as never;
    expect(getPMS(cultivar, form, standards)).toBe(7);
  });

  it('returns 0 when nothing is selected', () => {
    const form = { cultivarStandard: '', customPMS: '' } as never;
    expect(getPMS(cultivar, form, standards)).toBe(0);
  });
});
```

The second case is the one the spec calls out: without the `customPMS` fallback, an unrecorded PMS reaches `calculateResults`, which throws `PMS inválido` instead of letting the user type a value.

- [ ] **Step 2: Run them and watch them fail**

Run: `cd app && npm test -- spvCalculations`
Expected: FAIL — `getPMS` takes two arguments.

- [ ] **Step 3: Change the type and the lookup**

```ts
// spvCalculator.ts
cultivarStandard: string; // a standard id, 'other', or '' when unselected
```

```ts
// spvCalculations.ts
export function getPMS(
  cultivar: CultivarResponse,
  form: FormState,
  standards: StandardWithPms[]
): number {
  if (form.cultivarStandard === '') return 0
  if (form.cultivarStandard === 'other') return parseNumber(form.customPMS ?? '')

  const standard = standards.find(s => s.id === form.cultivarStandard)
  const recorded = standard?.pms[cultivar.id]
  // No recorded value is not an error: the user types it, exactly as 'other' does.
  if (recorded === undefined) return parseNumber(form.customPMS ?? '')
  return recorded
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd app && npm test -- spvCalculations`
Expected: PASS

- [ ] **Step 5: Make the dropdown data-driven**

In `SPVCalculator.tsx:94-98`, replace the two hardcoded options with the fetched standards mapped to `{label: s.name, value: s.id}`, keeping the existing translated "Other" entry last. A standard with no recorded PMS for the selected cultivar stays selectable and leaves the PMS field empty and editable.

- [ ] **Step 6: De-duplicate the PDF label**

`pdf.ts` builds the same podium/golden label twice (currently ~150-155 and ~264-266 — locate by the `form.cultivarStandard === 'podium'` pattern, not these numbers, since the file has been reshaped since this plan was drafted). Both sites currently declare a local `const standardLabel = ...`; that name collides with the new exported helper below, so both local declarations must be removed, not just their bodies replaced. Replace both with one helper:

```ts
export function standardLabel(form: FormState, standards: StandardWithPms[], t: TFunction): string {
  if (form.cultivarStandard === 'other') return t('calculator.standardOther')
  return standards.find(s => s.id === form.cultivarStandard)?.name ?? '-'
}
```

Standard names are admin-entered data, so they are returned verbatim and never passed through `t`. Also check `GeneratePDFDialog.tsx` (which grew substantially during the BRS-restricted-cultivars work — a pre-flight resolution effect, warning banner, `brsError` state) for the same podium/golden label pattern; if it duplicates the logic too, route it through this same helper instead of leaving a third copy.

- [ ] **Step 7: Verify**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 8: Commit**

```bash
git add app/src/features/calculator/ app/src/lib/pdf/ app/src/i18n/
git commit -m "feat(app): drive the calculator and PDF from brand standards"
```

---

### Task 12: End-to-end check

**Files:** none — verification only.

- [ ] **Step 1: Run the full stack and exercise the flow**

```bash
cd /home/samuel/code/sator
(./run up -d -q > /tmp/sator-run.log 2>&1 &)
for i in $(seq 1 60); do curl -sf http://localhost:8080/health >/dev/null 2>&1 && break; sleep 1; done
```

In the admin at `http://localhost:5174`: open a brand, add a standard, set a PMS value, share a second brand's standard with it, confirm the badge appears, edit the value and confirm both brands change, then rename one and choose "make independent" and confirm they diverge.

In the app at `http://localhost:5173`: log in with that brand's four-digit code, confirm the standard dropdown shows the brand's names and not Podium/Golden, pick a cultivar with no recorded PMS and confirm the field is empty and editable, and generate a PDF to confirm the standard name appears.

Use the `playwright-firefox` skill for browser driving — this machine has no Chrome.

- [ ] **Step 2: Tear down**

```bash
cd /home/samuel/code/sator && ./run down
```

- [ ] **Step 3: Final verification across all three components**

```bash
cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...
cd ../admin && npm test && npm run build && npm run lint
cd ../app && npm test && npm run build && npm run lint
```
Expected: all clean.

Report SSE behaviour and offline sync explicitly rather than folding them into "tests pass" — the generic checks cover neither.
