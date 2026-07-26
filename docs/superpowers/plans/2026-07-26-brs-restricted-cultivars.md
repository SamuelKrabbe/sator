# BRS-Restricted Cultivars Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mark cultivars as BRS (EMBRAPA-restricted) and force their PDF reports to carry a licensed brand's watermark instead of the user's own.

**Architecture:** One boolean on `cultivars` and two on `partner_brands`. `can_sell_brs` says a brand may watermark a BRS report; `is_default_brs_brand`, constrained to exactly one row by a partial unique index, says which licensed brand catches everyone else. The server resolves the watermark brand for the logged-in session and returns it already decided, so the client renders rather than chooses.

**Tech Stack:** Go 1.x + pgx/v5 + sqlc + goose migrations; React 19 + TypeScript + Chakra 3 + Vite in `admin/` and `app/`; vitest; jsPDF.

**Spec:** `docs/superpowers/specs/2026-07-26-brand-standards-design.md`

**Independent of** `2026-07-26-brand-standards.md`. Both touch `pdf.ts` and the cultivar payload, but different parts of each — build them in either order. This plan adds fields only, so unlike the standards plan it needs no API major bump.

## Global Constraints

- Never hand-edit `api/internal/db/sqlc/` — run `sqlc generate` from `api/` after touching `internal/db/queries/` or `internal/db/migrations/`.
- Every write follows: pgx transaction → `sqlc.New(tx)` querier → write → `CreateEvent` in the same tx → commit → `s.e.Broadcast(event)` only after commit succeeds.
- Existing SSE entity literals are plural table names — reuse `cultivars` and `partner_brands` here rather than inventing a new one, since this plan adds fields to existing entities.
- All domain errors go in `internal/my_errors` and must be added to the `HTTPStatus` switch.
- Frontend feature modules are imported through their barrel `index.ts` only.
- Portuguese-first for user-facing strings; add keys to all three of `{en,es,pt}.ts` in each app.
- Verification per component (mirrors CI): `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`; `cd admin` (or `app`) `&& npm test && npx tsc -b --noEmit && npm run lint`.
- Integration tests carry `//go:build integration` and need a live postgres: `./run up -d` first, then `cd api && go test -tags integration ./internal/server/`. Always `./run down` in the same session.
- Never commit unless the plan step says to, and never push.

---

## File Structure

**Created — api/**
- `internal/db/migrations/00019_add_brs_restriction.sql`
- `internal/partner_brands/brs_test.go` — pure-function resolution tests

**Modified — api/**
- `internal/db/queries/{cultivars,partner_brands}.sql`
- `internal/cultivar/{model,dto,mapper,service,handler}.go` — carry `is_brs`
- `internal/partner_brands/{model,dto,mapper,service,handler}.go` — carry the two flags, resolve the watermark brand
- `internal/my_errors/errors.go` + `HTTPStatus`
- `internal/server/routes.go` — register `GET /brs-brand`
- `internal/server/integration_test.go`

**Modified — admin/**
- `src/features/cultivars/types/cultivars.ts`, `components/CultivarDialog.tsx`, `components/CultivarsTable.tsx`
- partner brand form under `src/features/partners/components/`
- `src/i18n/translations/{en,es,pt}.ts`

**Created — app/**
- `src/features/brs/{types,api,index}.ts`

**Modified — app/**
- `src/lib/db/index.ts` — `DB_VERSION` bump, `brs_brand` store
- `src/features/cultivars/types/cultivars.ts`
- `src/features/calculator/components/GeneratePDFDialog.tsx`
- `src/lib/pdf/pdf.ts`
- `src/i18n/translations/{en,es,pt}.ts`

---

### Task 1: Schema and backfill

**Files:**
- Create: `api/internal/db/migrations/00019_add_brs_restriction.sql`
- Modify: `api/internal/db/queries/cultivars.sql`, `api/internal/db/queries/partner_brands.sql`

**Interfaces:**
- Consumes: nothing.
- Produces: columns `cultivars.is_brs`, `partner_brands.can_sell_brs`, `partner_brands.is_default_brs_brand`; sqlc methods `GetDefaultBrsBrand`, `ClearDefaultBrsBrand`, and updated cultivar/partner-brand params.

If the standards plan has already landed, name this file `00019_`; if not, it becomes `00018_`. Check `ls api/internal/db/migrations/ | tail -1` and number it one higher.

- [ ] **Step 1: Write the migration**

The constraint and partial index below were validated against Postgres 16: a second default is rejected with `duplicate key value violates unique constraint "one_default_brs_brand"`, and an unlicensed default is rejected by the check constraint.

```sql
-- +goose Up
-- +goose StatementBegin
ALTER TABLE cultivars
    ADD COLUMN is_brs BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE partner_brands
    ADD COLUMN can_sell_brs BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN is_default_brs_brand BOOLEAN NOT NULL DEFAULT false,
    ADD CONSTRAINT default_brs_brand_must_sell_brs
        CHECK (NOT is_default_brs_brand OR can_sell_brs);

CREATE UNIQUE INDEX one_default_brs_brand
    ON partner_brands (is_default_brs_brand) WHERE is_default_brs_brand;
-- +goose StatementEnd

-- +goose StatementBegin
UPDATE cultivars SET is_brs = true WHERE name ILIKE 'BRS%';

UPDATE partner_brands SET can_sell_brs = true
WHERE name IN ('Ponto Alto', 'Nova Safra');

UPDATE partner_brands SET is_default_brs_brand = true
WHERE name = 'Ponto Alto'
  AND can_sell_brs
  AND NOT EXISTS (SELECT 1 FROM partner_brands WHERE is_default_brs_brand);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS one_default_brs_brand;

ALTER TABLE partner_brands
    DROP CONSTRAINT IF EXISTS default_brs_brand_must_sell_brs,
    DROP COLUMN can_sell_brs,
    DROP COLUMN is_default_brs_brand;

ALTER TABLE cultivars DROP COLUMN is_brs;
-- +goose StatementEnd
```

Both backfills match on names, which is exactly the heuristic the runtime model deliberately refuses to rely on. The `NOT EXISTS` guard keeps the migration idempotent against the partial index. **After deploying, open the admin and verify which cultivars got flagged and which brands got the two flags** — a renamed brand or an unconventionally named cultivar will be silently wrong.

- [ ] **Step 2: Add the queries**

In `api/internal/db/queries/partner_brands.sql`:

```sql
-- name: GetDefaultBrsBrand :one
SELECT pb.id, pb.name, pb.logo_image_id, p.logo_image_id AS partner_logo_image_id
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.is_default_brs_brand;

-- name: GetBrsBrandByID :one
SELECT pb.id, pb.name, pb.can_sell_brs, pb.logo_image_id, p.logo_image_id AS partner_logo_image_id
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.id = $1;

-- name: ClearDefaultBrsBrand :exec
UPDATE partner_brands SET is_default_brs_brand = false, updated_at = NOW()
WHERE is_default_brs_brand;
```

Add `is_brs` to every explicit column list in `cultivars.sql` and to the create/update params. Add `can_sell_brs` and `is_default_brs_brand` to the partner-brand create/update params and select lists.

- [ ] **Step 3: Generate and run**

```bash
cd api && sqlc generate
cd /home/samuel/code/sator && ./run up -d && ./run migrate && ./run down
```
Expected: migration applies cleanly.

- [ ] **Step 4: Commit**

```bash
git add api/internal/db/
git commit -m "feat(api): add BRS restriction flags to cultivars and partner brands"
```

---

### Task 2: Watermark resolution

**Files:**
- Modify: `api/internal/partner_brands/{model,dto,mapper,service,handler}.go`
- Modify: `api/internal/my_errors/errors.go`
- Modify: `api/internal/server/routes.go`
- Test: `api/internal/partner_brands/brs_test.go`

**Interfaces:**
- Consumes: Task 1's queries.
- Produces:
  - `BrsBrandModel{ID uuid.UUID; Name string; PartnerLogoImageID uuid.UUID; BrandLogoImageID uuid.UUID}`
  - `func resolveBrsBrand(session brsCandidate, fallback *brsCandidate) (brsCandidate, error)` — pure, unit-tested
  - `func (s *PartnerBrandsService) ResolveBrsBrandForSession(ctx, brandID uuid.UUID) (BrsBrandModel, error)`
  - `GET /brs-brand` returning `BrsBrandResponse{id, name, partner_logo_image_id, brand_logo_image_id}`

- [ ] **Step 1: Write the failing resolution tests**

The rule is worth isolating from the database so it can be tested as a pure function, matching how `cultivar/service_test.go` tests validators.

```go
package partner_brands

import (
	"errors"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

func TestResolveBrsBrand(t *testing.T) {
	sessionID := uuid.New()
	fallbackID := uuid.New()

	licensedSession := brsCandidate{ID: sessionID, Name: "Nova Safra", CanSellBrs: true}
	plainSession := brsCandidate{ID: sessionID, Name: "Marca X", CanSellBrs: false}
	fallback := brsCandidate{ID: fallbackID, Name: "Ponto Alto", CanSellBrs: true}

	t.Run("a licensed brand watermarks with itself", func(t *testing.T) {
		got, err := resolveBrsBrand(licensedSession, &fallback)
		if err != nil {
			t.Fatalf("expected no error, got %v", err)
		}
		if got.ID != sessionID {
			t.Fatalf("expected the session brand %v, got %v", sessionID, got.ID)
		}
	})

	t.Run("a licensed brand resolves even with no default configured", func(t *testing.T) {
		got, err := resolveBrsBrand(licensedSession, nil)
		if err != nil {
			t.Fatalf("expected no error, got %v", err)
		}
		if got.ID != sessionID {
			t.Fatalf("expected the session brand, got %v", got.ID)
		}
	})

	t.Run("an unlicensed brand falls back to the default", func(t *testing.T) {
		got, err := resolveBrsBrand(plainSession, &fallback)
		if err != nil {
			t.Fatalf("expected no error, got %v", err)
		}
		if got.ID != fallbackID {
			t.Fatalf("expected the fallback brand %v, got %v", fallbackID, got.ID)
		}
	})

	t.Run("no default and an unlicensed brand is an error, never a wrong brand", func(t *testing.T) {
		_, err := resolveBrsBrand(plainSession, nil)
		if !errors.Is(err, myerrors.ErrNoBrsBrandConfigured) {
			t.Fatalf("expected ErrNoBrsBrandConfigured, got %v", err)
		}
	})
}
```

The last case is the point of the whole feature: silently watermarking a restricted report with the user's own unlicensed brand is worse than refusing.

- [ ] **Step 2: Run them and watch them fail**

Run: `cd api && go test ./internal/partner_brands/ -v`
Expected: FAIL — `brsCandidate` and `resolveBrsBrand` undefined.

- [ ] **Step 3: Add the error**

In `internal/my_errors/errors.go`:

```go
ErrNoBrsBrandConfigured = errors.New("no brand is configured to sell BRS cultivars")
```

In the `HTTPStatus` switch:

```go
case errors.Is(err, ErrNoBrsBrandConfigured):
	return http.StatusNotFound
```

- [ ] **Step 4: Implement resolution**

```go
type brsCandidate struct {
	ID                 uuid.UUID
	Name               string
	CanSellBrs         bool
	PartnerLogoImageID uuid.UUID
	BrandLogoImageID   uuid.UUID
}

// The session's own brand wins when it is licensed; otherwise the single
// designated default carries the report. Returning an error rather than the
// session brand is deliberate — an unlicensed watermark on a BRS report is the
// exact failure this feature exists to prevent.
func resolveBrsBrand(session brsCandidate, fallback *brsCandidate) (brsCandidate, error) {
	if session.CanSellBrs {
		return session, nil
	}
	if fallback == nil {
		return brsCandidate{}, myerrors.ErrNoBrsBrandConfigured
	}
	return *fallback, nil
}
```

The service method loads both candidates and delegates:

```go
func (s *PartnerBrandsService) ResolveBrsBrandForSession(
	ctx context.Context,
	brandID uuid.UUID,
) (BrsBrandModel, error) {
	sessionRow, err := s.q.GetBrsBrandByID(ctx, brandID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return BrsBrandModel{}, myerrors.ErrPartnerBrandNotFound
		}
		return BrsBrandModel{}, fmt.Errorf("getting session brand: %w", err)
	}

	session := brsCandidate{
		ID:                 sessionRow.ID,
		Name:               sessionRow.Name,
		CanSellBrs:         sessionRow.CanSellBrs,
		PartnerLogoImageID: sessionRow.PartnerLogoImageID,
		BrandLogoImageID:   sessionRow.LogoImageID,
	}

	var fallback *brsCandidate
	defaultRow, err := s.q.GetDefaultBrsBrand(ctx)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return BrsBrandModel{}, fmt.Errorf("getting default BRS brand: %w", err)
	}
	if err == nil {
		fallback = &brsCandidate{
			ID:                 defaultRow.ID,
			Name:               defaultRow.Name,
			CanSellBrs:         true,
			PartnerLogoImageID: defaultRow.PartnerLogoImageID,
			BrandLogoImageID:   defaultRow.LogoImageID,
		}
	}

	resolved, err := resolveBrsBrand(session, fallback)
	if err != nil {
		return BrsBrandModel{}, err
	}

	return BrsBrandModel{
		ID:                 resolved.ID,
		Name:               resolved.Name,
		PartnerLogoImageID: resolved.PartnerLogoImageID,
		BrandLogoImageID:   resolved.BrandLogoImageID,
	}, nil
}
```

Use the generated field names from `internal/db/sqlc/partner_brands.sql.go` — the aliases above are what the queries in Task 1 produce, but verify rather than assume.

- [ ] **Step 5: Handle setting the default**

In the partner-brand update service method, when the request sets `is_default_brs_brand` to true, call `qtx.ClearDefaultBrsBrand(ctx)` first, inside the same transaction. Without this the partial unique index rejects the write and the admin has to unset the old holder by hand.

- [ ] **Step 6: Add the route**

```go
handle("GET "+api+"/brs-brand", brandOnly(partnerBrandsHandler.GetBrsBrand))
```

`brandOnly`, because the brand comes from the session. The handler reads the brand id from context exactly as other brand-scoped handlers do, then calls `ResolveBrsBrandForSession`.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`
Expected: PASS

- [ ] **Step 8: Commit**

```bash
git add api/internal/partner_brands/ api/internal/my_errors/ api/internal/server/routes.go
git commit -m "feat(api): resolve the BRS watermark brand for a session"
```

---

### Task 3: Carry is_brs through the cultivar domain

**Files:**
- Modify: `api/internal/cultivar/{model,dto,mapper,service,handler}.go`

**Interfaces:**
- Consumes: Task 1's `cultivars.is_brs`.
- Produces: `CultivarModel.IsBrs bool`, `is_brs` on the cultivar create request, update request (as `*bool`) and response.

- [ ] **Step 1: Add the field everywhere**

Mirror how `Name` flows: `model.go` gets `IsBrs bool`; `dto.go` gets `IsBrs bool` on create, `IsBrs *bool` on update, `IsBrs bool` on the response; `mapper.go` maps it in both directions; `service.go` takes it as a parameter on create and `*bool` on update following the existing `if x != nil` pattern; `handler.go` passes it through.

- [ ] **Step 2: Verify**

Run: `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`
Expected: pass.

- [ ] **Step 3: Commit**

```bash
git add api/internal/cultivar/
git commit -m "feat(api): expose is_brs on cultivars"
```

---

### Task 4: Integration coverage

**Files:**
- Modify: `api/internal/server/integration_test.go`

- [ ] **Step 1: Write the failing tests**

One function each:

1. **A licensed session brand resolves to itself.** Flag a brand `can_sell_brs`, log in with its code, `GET /brs-brand`, assert the returned id is that brand.
2. **An unlicensed session brand resolves to the default.**
3. **No default configured and an unlicensed brand returns 404**, not a brand.
4. **Setting the default moves it.** Set brand A default, then set brand B default; assert A is no longer default and exactly one row holds the flag.
5. **The check constraint rejects an unlicensed default** — attempt to set `is_default_brs_brand` on a brand without `can_sell_brs` and assert a 4xx rather than a 500.
6. **Cultivar `is_brs` round-trips** through create and update.

- [ ] **Step 2: Run, fix, rerun**

```bash
cd /home/samuel/code/sator && ./run up -d
for i in $(seq 1 60); do curl -sf http://localhost:8080/health >/dev/null 2>&1 && break; sleep 1; done
cd api && go test -tags integration ./internal/server/ -run TestBrs -v
cd /home/samuel/code/sator && ./run down
```
Expected: FAIL first, PASS after fixes.

- [ ] **Step 3: Commit**

```bash
git add api/internal/server/integration_test.go
git commit -m "test(api): cover BRS watermark brand resolution"
```

---

### Task 5: Admin — BRS checkbox with prefix autodetect

**Files:**
- Modify: `admin/src/features/cultivars/types/cultivars.ts`, `components/CultivarDialog.tsx`, `components/CultivarsTable.tsx`
- Modify: `admin/src/i18n/translations/{en,es,pt}.ts`
- Test: `admin/src/features/cultivars/components/CultivarDialog.test.tsx`

**Interfaces:**
- Consumes: Task 3's `is_brs`.
- Produces: `is_brs` on the admin cultivar types; a BRS checkbox in the dialog.

- [ ] **Step 1: Add the i18n keys**

Portuguese values; mirror into `en.ts` and `es.ts`:

```ts
isBrsLabel: 'Cultivar BRS (restrita)',
isBrsAutoDetected: 'Marcado automaticamente porque o nome começa com "BRS". Você pode desmarcar.',
columnIsBrs: 'BRS',
```

- [ ] **Step 2: Write the failing autodetect test**

```ts
import { describe, it, expect } from 'vitest';
import { shouldAutoCheckBrs } from './CultivarDialog';

describe('shouldAutoCheckBrs', () => {
  it('detects a BRS prefix', () => {
    expect(shouldAutoCheckBrs('BRS Quenia', false)).toBe(true);
  });

  it('is case insensitive', () => {
    expect(shouldAutoCheckBrs('brs quenia', false)).toBe(true);
  });

  it('ignores BRS elsewhere in the name', () => {
    expect(shouldAutoCheckBrs('Capim BRS', false)).toBe(false);
  });

  it('stops overriding once the admin has touched the checkbox', () => {
    expect(shouldAutoCheckBrs('BRS Quenia', true)).toBe(false);
  });
});
```

The last case is why this is a named function rather than an inline effect: without it, an admin who unticks a false positive watches it re-tick on the next keystroke.

- [ ] **Step 3: Run it and watch it fail**

Run: `cd admin && npm test -- CultivarDialog`
Expected: FAIL — `shouldAutoCheckBrs` is not exported.

- [ ] **Step 4: Implement**

```ts
export function shouldAutoCheckBrs(name: string, userTouchedBrs: boolean): boolean {
  if (userTouchedBrs) return false;
  return /^brs/i.test(name.trim());
}
```

Wire it into the dialog: track a `userTouchedBrs` state set to `true` in the checkbox's own change handler, and on each name change set the checkbox from `shouldAutoCheckBrs(name, userTouchedBrs)` only when it returns true. Show `isBrsAutoDetected` beneath the checkbox while it was set automatically. Reset `userTouchedBrs` to `false` when the dialog opens.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `cd admin && npm test -- CultivarDialog`
Expected: PASS

- [ ] **Step 6: Add the table column**

Add a BRS indicator column to `CultivarsTable.tsx` using `columnIsBrs`.

- [ ] **Step 7: Verify**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint`
Expected: pass.

- [ ] **Step 8: Commit**

```bash
git add admin/src/features/cultivars/ admin/src/i18n/
git commit -m "feat(admin): flag BRS cultivars with name-prefix autodetect"
```

---

### Task 6: Admin — brand BRS flags

**Files:**
- Modify: the partner brand form under `admin/src/features/partners/components/`
- Modify: `admin/src/i18n/translations/{en,es,pt}.ts`

- [ ] **Step 1: Add the i18n keys**

```ts
canSellBrsLabel: 'Pode vender cultivares BRS',
isDefaultBrsBrandLabel: 'Marca padrão para relatórios BRS',
isDefaultBrsBrandHint: 'Relatórios de cultivares BRS de marcas não licenciadas usarão esta marca. Ativar aqui remove de {{brand}}.',
```

- [ ] **Step 2: Add the controls**

A `can_sell_brs` checkbox, and an `is_default_brs_brand` toggle enabled only when `can_sell_brs` is checked — mirroring the database check constraint so the user never sends a request the database will reject. When another brand currently holds the default, show `isDefaultBrsBrandHint` with that brand's name.

- [ ] **Step 3: Verify**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add admin/src/features/partners/ admin/src/i18n/
git commit -m "feat(admin): configure which brands may watermark BRS reports"
```

---

### Task 7: App — BRS brand fetch and offline cache

**Files:**
- Create: `app/src/features/brs/{types,api,index}.ts`
- Modify: `app/src/lib/db/index.ts`
- Modify: `app/src/features/cultivars/types/cultivars.ts`

**Interfaces:**
- Consumes: `GET /brs-brand`.
- Produces:
  - `BrsBrand{id: string; name: string; partner_logo_image_id: string; brand_logo_image_id: string}`
  - `getBrsBrand(): Promise<BrsBrand | null>` — `null` on 404, which means unconfigured
  - IndexedDB store `brs_brand`

- [ ] **Step 1: Bump DB_VERSION and add the store**

In `app/src/lib/db/index.ts`, increment `DB_VERSION` by one and add, guarded like its neighbours:

```ts
if (!db.objectStoreNames.contains("brs_brand")) {
  db.createObjectStore("brs_brand", { keyPath: "id" });
}
```

If the standards plan already bumped this to 4, go to 5. The store must be cached: without it a BRS report cannot be generated offline, even though the rest of the app works offline.

- [ ] **Step 2: Add `is_brs` to the cultivar type and write the API module**

`getBrsBrand` returns `null` rather than throwing on 404, because "no brand configured" is a state the UI renders, not an error it reports.

- [ ] **Step 3: Verify**

Run: `cd app && npx tsc -b --noEmit`
Expected: pass.

- [ ] **Step 4: Commit**

```bash
git add app/src/features/brs/ app/src/lib/db/ app/src/features/cultivars/
git commit -m "feat(app): fetch and cache the BRS watermark brand"
```

---

### Task 8: App — BRS warning and watermark swap

**Files:**
- Modify: `app/src/features/calculator/components/GeneratePDFDialog.tsx:44-47,57,115-144`
- Modify: `app/src/lib/pdf/pdf.ts:430-433`
- Modify: `app/src/i18n/translations/{en,es,pt}.ts`
- Test: `app/src/lib/pdf/watermark.test.ts`

**Interfaces:**
- Consumes: Task 7's `BrsBrand` and `is_brs`.
- Produces: `resolveWatermark(cultivarIsBrs, sessionWatermark, brsBrandWatermark)` returning `WatermarkData | null` — `null` means generation must be blocked.

- [ ] **Step 1: Add the i18n keys**

```ts
brsWarningTitle: 'Cultivar restrita',
brsWarningBody: 'Esta é uma cultivar BRS, de uso restrito. O relatório será emitido com a marca {{brand}}.',
brsUnavailable: 'Não é possível emitir o relatório desta cultivar BRS: nenhuma marca licenciada está configurada. Fale com o suporte.',
```

- [ ] **Step 2: Write the failing watermark tests**

```ts
import { describe, it, expect } from 'vitest';
import { resolveWatermark } from './watermark';

const session = { partnerLogoUrl: 'session-partner', partnerBrandLogoUrl: 'session-brand' };
const brs = { partnerLogoUrl: 'brs-partner', partnerBrandLogoUrl: 'brs-brand' };

describe('resolveWatermark', () => {
  it('uses the session watermark for a normal cultivar', () => {
    expect(resolveWatermark(false, session, brs)).toEqual(session);
  });

  it('replaces both halves for a BRS cultivar', () => {
    expect(resolveWatermark(true, session, brs)).toEqual(brs);
  });

  it('still uses the session watermark for a normal cultivar with no BRS brand', () => {
    expect(resolveWatermark(false, session, null)).toEqual(session);
  });

  it('blocks generation for a BRS cultivar with no BRS brand', () => {
    expect(resolveWatermark(true, session, null)).toBeNull();
  });
});
```

The last case must be `null`, not a fallback to `session`: an unlicensed watermark on a restricted report is the failure this feature exists to prevent.

- [ ] **Step 3: Run and watch fail**

Run: `cd app && npm test -- watermark`
Expected: FAIL — module not found.

- [ ] **Step 4: Implement**

`WatermarkData` is currently declared in `GeneratePDFDialog.tsx:44-47`. Move it to `app/src/lib/pdf/` and re-export it from there first — leaving it in the dialog would make `watermark.ts` import from a component that imports `watermark.ts` back. Update the existing import in `pdf.ts:106`.

```ts
// app/src/lib/pdf/watermark.ts
import type { WatermarkData } from './types';

export function resolveWatermark(
  cultivarIsBrs: boolean,
  sessionWatermark: WatermarkData,
  brsWatermark: WatermarkData | null
): WatermarkData | null {
  if (!cultivarIsBrs) return sessionWatermark;
  return brsWatermark;
}
```

- [ ] **Step 5: Run to verify pass**

Run: `cd app && npm test -- watermark`
Expected: PASS

- [ ] **Step 6: Wire the dialog**

In `GeneratePDFDialog.tsx`, when the selected cultivar has `is_brs`:
- Show `brsWarningTitle` / `brsWarningBody` with the resolved brand's name. Informational only — the user acknowledges, never chooses.
- Build `WatermarkData` from the BRS brand's two `logo_image_id`s through the existing `getImageURL` flow, instead of the session brand's.
- When `resolveWatermark` returns `null`, disable the generate button and show `brsUnavailable`. Leave every other calculator function working.

- [ ] **Step 7: Fix the fallback logos**

`pdf.ts:430-433` hardcodes `/logos/mhm/mhm_160.png` and `/logos/basso/basso_160.png` as the fallbacks used when a presigned URL fails to load. On a BRS report that silently stamps the wrong brand.

Make the fallbacks a parameter of the watermark config rather than constants, and for a BRS report pass `null` fallbacks so a failed load aborts generation with `brsUnavailable` instead of substituting a different brand. Keep the existing bundled fallbacks for non-BRS reports, where an approximate watermark is harmless.

- [ ] **Step 8: Verify**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: pass.

- [ ] **Step 9: Commit**

```bash
git add app/src/features/calculator/ app/src/lib/pdf/ app/src/i18n/
git commit -m "feat(app): warn on BRS cultivars and watermark with the licensed brand"
```

---

### Task 9: End-to-end check

**Files:** none — verification only.

- [ ] **Step 1: Run the stack and exercise the flow**

```bash
cd /home/samuel/code/sator
(./run up -d -q > /tmp/sator-run.log 2>&1 &)
for i in $(seq 1 60); do curl -sf http://localhost:8080/health >/dev/null 2>&1 && break; sleep 1; done
```

In the admin at `http://localhost:5174`: confirm the migration flagged the `BRS%` cultivars, create a cultivar named `BRS Teste` and watch the checkbox tick itself, untick it and keep typing to confirm it stays unticked, then check the two brand flags and confirm moving the default clears the previous holder.

In the app at `http://localhost:5173`: log in as an unlicensed brand, pick a BRS cultivar, confirm the warning names the default brand, generate the PDF and confirm the watermark is the licensed brand and not the session's. Then log in as a licensed brand and confirm it watermarks with itself. Use the `playwright-firefox` skill — no Chrome on this machine.

- [ ] **Step 2: Tear down**

```bash
cd /home/samuel/code/sator && ./run down
```

- [ ] **Step 3: Final verification**

```bash
cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...
cd ../admin && npm test && npm run build && npm run lint
cd ../app && npm test && npm run build && npm run lint
```
Expected: all clean.

State the watermark result explicitly rather than folding it into "tests pass" — the automated checks cover `resolveWatermark` but not what actually lands on the rendered PDF.
