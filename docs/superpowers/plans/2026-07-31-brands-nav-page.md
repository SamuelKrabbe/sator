# Brands Top-Level Nav Page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give brands their own top-level nav page (`/brands`) listing every brand across every partner, with an explicit partner picker at creation time, replacing the current nested Partners→BrandsDialog→BrandFormDialog flow.

**Architecture:** One new staff-only read endpoint (`GET /partnerbrands`) backed by an already-generated-but-unused sqlc query; the admin app's `PartnersProvider` grows a global `allBrands` list (same cache-then-sync shape it already uses for `partners`); a new `BrandsGrid` page reuses the existing `PartnerBrandFormDialog` (which gains a partner picker) instead of the deleted `PartnerBrandsDialog`.

**Tech Stack:** Go 1.x / net/http / pgx / sqlc (`api/`); React 19 + TypeScript + Chakra UI 3 + react-router-dom + IndexedDB (`admin/`).

## Global Constraints

- Domain language is Portuguese in product-facing copy; identifiers/routes/code stay English (per `CLAUDE.md`).
- `admin/src/i18n/translations/pt.ts` is the type source of truth (`Dict = typeof pt`); `en.ts`/`es.ts` are `satisfies typeof pt` and must declare exactly the same keys.
- No migration and no `sqlc generate` needed anywhere in this plan — the one query this relies on (`ListPartnerBrands`) already exists, generated, unused.
- Follow existing conventions exactly: Chakra prop style (`_light`/`_dark` color objects, `pasture`/`warning` palette), the cache-first-then-background-sync pattern already used by `partners`, and the two-click delete-confirm button pattern used throughout this app.
- Run `go build ./... && go vet ./... && go test ./...` from `api/` and `npm run lint && npx tsc -b --noEmit && npm test` from `admin/` before considering any task done — see the `run-sator` skill for the exact commands this repo expects.

---

### Task 1: Backend — `GET /partnerbrands` list-all-brands endpoint

**Files:**
- Modify: `api/internal/partner_brands/service.go` (add `ListAllPartnerBrands`)
- Modify: `api/internal/partner_brands/mapper.go` (add `FromListAllRows`)
- Modify: `api/internal/partner_brands/handler.go` (add `ListAllPartnerBrands` handler method)
- Modify: `api/internal/server/routes.go:177` (register the route)
- Test: `api/internal/partner_brands/service_test.go` (new file)

**Interfaces:**
- Consumes: `sqlc.Querier.ListPartnerBrands(ctx) ([]sqlc.ListPartnerBrandsRow, error)` — already generated in `api/internal/db/sqlc/partner_brands.sql.go:278`, currently called by nothing.
- Produces: `PartnerBrandService.ListAllPartnerBrands(ctx context.Context) ([]PartnerBrandModel, error)`; `PartnerBrandHandler.ListAllPartnerBrands(w http.ResponseWriter, r *http.Request)`; route `GET /api/v1/partnerbrands` (staff-only) returning `[]PartnerBrandResponse` (same shape as every other partner-brand endpoint).

- [ ] **Step 1: Write the failing service test**

Create `api/internal/partner_brands/service_test.go`:

```go
package partnerbrands

import (
	"context"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// fakeBrandQuerier implements sqlc.Querier via a nil embed (unimplemented
// methods panic loudly if hit) and overrides only the read path
// ListAllPartnerBrands uses.
type fakeBrandQuerier struct {
	sqlc.Querier
	list []sqlc.ListPartnerBrandsRow
}

func (f *fakeBrandQuerier) ListPartnerBrands(_ context.Context) ([]sqlc.ListPartnerBrandsRow, error) {
	return f.list, nil
}

func newTestBrandService(q *fakeBrandQuerier) *PartnerBrandService {
	return NewPartnerBrandService(nil, q, nil, nil)
}

func TestListAllPartnerBrands_Empty(t *testing.T) {
	s := newTestBrandService(&fakeBrandQuerier{})

	brands, err := s.ListAllPartnerBrands(context.Background())
	if err != nil {
		t.Fatalf("ListAllPartnerBrands: %v", err)
	}
	if len(brands) != 0 {
		t.Fatalf("expected 0 brands, got %d", len(brands))
	}
}

func TestListAllPartnerBrands(t *testing.T) {
	partnerA, partnerB := uuid.New(), uuid.New()
	q := &fakeBrandQuerier{list: []sqlc.ListPartnerBrandsRow{
		{ID: uuid.New(), PartnerID: partnerA, Name: "Nova Safra", Code: "1111", CanSellBrs: true},
		{ID: uuid.New(), PartnerID: partnerB, Name: "Ponto Alto", Code: "2222", IsDefaultBrsBrand: true},
	}}
	s := newTestBrandService(q)

	brands, err := s.ListAllPartnerBrands(context.Background())
	if err != nil {
		t.Fatalf("ListAllPartnerBrands: %v", err)
	}
	if len(brands) != 2 {
		t.Fatalf("expected 2 brands, got %d", len(brands))
	}
	if brands[0].PartnerID != partnerA || brands[0].Name != "Nova Safra" || !brands[0].CanSellBrs {
		t.Fatalf("mismatch on first brand: %+v", brands[0])
	}
	if brands[1].PartnerID != partnerB || !brands[1].IsDefaultBrsBrand {
		t.Fatalf("mismatch on second brand: %+v", brands[1])
	}
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd api && go test ./internal/partner_brands/... -run TestListAllPartnerBrands -v`
Expected: FAIL with `s.ListAllPartnerBrands undefined (type *PartnerBrandService has no field or method ListAllPartnerBrands)`.

- [ ] **Step 3: Add the service method**

In `api/internal/partner_brands/service.go`, add right after `ListPartnerBrandsByPartnerID` (around line 315):

```go
// ListAllPartnerBrands returns every brand across every partner, for the
// admin Brands page's global grid (staff-only — see
// PartnerBrandHandler.ListAllPartnerBrands).
func (s *PartnerBrandService) ListAllPartnerBrands(ctx context.Context) ([]PartnerBrandModel, error) {
	dbBrands, err := s.q.ListPartnerBrands(ctx)
	if err != nil {
		return nil, fmt.Errorf("listing all partner brands: %w", err)
	}
	return FromListAllRows(dbBrands), nil
}
```

- [ ] **Step 4: Add the mapper**

In `api/internal/partner_brands/mapper.go`, add right after `FromListRows` (end of file):

```go
// FromListAllRows handles ListPartnerBrands' joined rows (the cross-partner
// list, as opposed to FromListRows' per-partner ListPartnerBrandsByPartnerID
// rows — same fields, different generated row type).
func FromListAllRows(rows []sqlc.ListPartnerBrandsRow) []PartnerBrandModel {
	models := make([]PartnerBrandModel, len(rows))
	for i, row := range rows {
		models[i] = PartnerBrandModel{
			ID:          row.ID,
			PartnerID:   row.PartnerID,
			Name:        row.Name,
			LogoImageID: row.LogoImageID,
			LogoImage: image.SummaryFromJoinFields(
				row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash,
			),
			Code:              row.Code,
			CanSellBrs:        row.CanSellBrs,
			IsDefaultBrsBrand: row.IsDefaultBrsBrand,
			CreatedAt:         row.CreatedAt,
			UpdatedAt:         row.UpdatedAt,
		}
	}
	return models
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd api && go test ./internal/partner_brands/... -run TestListAllPartnerBrands -v`
Expected: PASS (both `TestListAllPartnerBrands_Empty` and `TestListAllPartnerBrands`).

- [ ] **Step 6: Add the handler method**

In `api/internal/partner_brands/handler.go`, add right after `ListPartnerBrandsByPartnerID` (around line 178):

```go
// ListAllPartnerBrands returns every brand across every partner for the
// admin Brands page's global grid (staff-only — see
// PartnerBrandService.ListAllPartnerBrands).
func (h *PartnerBrandHandler) ListAllPartnerBrands(w http.ResponseWriter, r *http.Request) {
	brands, err := h.s.ListAllPartnerBrands(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponses(brands))
}
```

- [ ] **Step 7: Register the route**

In `api/internal/server/routes.go`, add this line right before line 177 (`GET .../partners/{id}/brands`), inside the existing "Partner Brands Operations" block:

```go
	handle("GET    "+api+"/partnerbrands", staffOnly(partnerBrandsHandler.ListAllPartnerBrands))
```

- [ ] **Step 8: Build and run the full backend test suite**

Run: `cd api && go build ./... && go vet ./... && go test ./...`
Expected: builds clean, all tests pass (including the two new ones).

- [ ] **Step 9: Commit**

```bash
git add api/internal/partner_brands/service.go api/internal/partner_brands/mapper.go api/internal/partner_brands/handler.go api/internal/partner_brands/service_test.go api/internal/server/routes.go
git commit -m "feat(api): add staff-only GET /partnerbrands list-all endpoint"
```

---

### Task 2: Admin — i18n keys for the Brands page and partner picker

**Files:**
- Modify: `admin/src/i18n/translations/pt.ts`
- Modify: `admin/src/i18n/translations/en.ts`
- Modify: `admin/src/i18n/translations/es.ts`

**Interfaces:**
- Produces: `DictKey` values `nav.brands`, `brands.pageTitle`, `brands.searchPlaceholder`, `brands.emptyState`, `brands.loadError`, `brands.partnerFilterLabel`, `brands.allPartnersOption`, `brands.brsBadge`, `brands.defaultBrsBadge`, `partnersBrandFormDialog.partnerLabel` — all later tasks that call `t(...)` with these keys depend on them existing here first (TypeScript checks `DictKey` against `pt.ts` at compile time).

- [ ] **Step 1: Add the `nav.brands` key to all three files**

In `admin/src/i18n/translations/pt.ts:20-25`:
```ts
  nav: {
    partners: 'Parceiros',
    brands: 'Marcas',
    cultivars: 'Cultivares',
    users: 'Usuários',
    profile: 'Perfil',
  },
```

In `admin/src/i18n/translations/en.ts:22-27`:
```ts
  nav: {
    partners: 'Partners',
    brands: 'Brands',
    cultivars: 'Cultivars',
    users: 'Users',
    profile: 'Profile',
  },
```

In `admin/src/i18n/translations/es.ts` (same block, line ~22-27):
```ts
  nav: {
    partners: 'Socios',
    brands: 'Marcas',
    cultivars: 'Cultivos',
    users: 'Usuarios',
    profile: 'Perfil',
  },
```
(Only add the `brands:` line — keep whatever `cultivars`/`users`/`profile` values already exist in `es.ts`; check the file before pasting the whole block so you don't overwrite existing translations.)

- [ ] **Step 2: Add the `brands` section, right after `partnersBrandFormDialog` and before `users`, in `pt.ts`**

`admin/src/i18n/translations/pt.ts`, right after the `partnersBrandFormDialog: { ... }` block closes (line 341) and before `users: {`:

```ts
  brands: {
    pageTitle: 'Marcas',
    searchPlaceholder: 'Buscar marca ou parceiro...',
    emptyState: 'Nenhuma marca encontrada.',
    loadError: 'Não foi possível carregar as marcas.',
    partnerFilterLabel: 'Filtrar por parceiro',
    allPartnersOption: 'Todos os parceiros',
    brsBadge: 'BRS',
    defaultBrsBadge: 'BRS padrão',
  },
```

- [ ] **Step 3: Add the matching `brands` section to `en.ts`**

Same position in `admin/src/i18n/translations/en.ts` (after `partnersBrandFormDialog`, before `users`):

```ts
  brands: {
    pageTitle: 'Brands',
    searchPlaceholder: 'Search brand or partner...',
    emptyState: 'No brands found.',
    loadError: 'Could not load brands.',
    partnerFilterLabel: 'Filter by partner',
    allPartnersOption: 'All partners',
    brsBadge: 'BRS',
    defaultBrsBadge: 'Default BRS',
  },
```

- [ ] **Step 4: Add the matching `brands` section to `es.ts`**

Same position in `admin/src/i18n/translations/es.ts`:

```ts
  brands: {
    pageTitle: 'Marcas',
    searchPlaceholder: 'Buscar marca o socio...',
    emptyState: 'No se encontraron marcas.',
    loadError: 'No se pudieron cargar las marcas.',
    partnerFilterLabel: 'Filtrar por socio',
    allPartnersOption: 'Todos los socios',
    brsBadge: 'BRS',
    defaultBrsBadge: 'BRS predeterminado',
  },
```

- [ ] **Step 5: Add the one new `partnersBrandFormDialog` key (partner picker label) to all three files**

In `pt.ts`, inside the existing `partnersBrandFormDialog: { ... }` block, add as the first entry:
```ts
  partnersBrandFormDialog: {
    partnerLabel: 'Parceiro',
    addTitle: 'Adicionar marca',
    ...
```
In `en.ts`:
```ts
  partnersBrandFormDialog: {
    partnerLabel: 'Partner',
    addTitle: 'Add brand',
    ...
```
In `es.ts`:
```ts
  partnersBrandFormDialog: {
    partnerLabel: 'Socio',
    addTitle: 'Agregar marca',
    ...
```

- [ ] **Step 6: Typecheck**

Run: `cd admin && npx tsc -b --noEmit`
Expected: clean (no `DictKey`/`satisfies typeof pt` errors). If `en.ts`/`es.ts` are missing a key or have an extra one, this is where it surfaces.

- [ ] **Step 7: Commit**

```bash
git add admin/src/i18n/translations/pt.ts admin/src/i18n/translations/en.ts admin/src/i18n/translations/es.ts
git commit -m "feat(admin): add i18n keys for the Brands page and partner picker"
```

---

### Task 3: Admin — data layer (api, storage, repository) for the global brands list

**Files:**
- Modify: `admin/src/features/partners/api/partnerBrands.ts` (add `getAllPartnerBrands`, remove the now-dead per-partner `getPartnerBrands`)
- Modify: `admin/src/features/partners/storage/partnerBrandsStorage.ts` (remove the two now-dead per-partner cache helpers)
- Modify: `admin/src/features/partners/storage/index.ts` (drop their exports)
- Modify: `admin/src/features/partners/repository.ts` (add `getCachedAllBrands`/`syncAllBrandsWithServer`, drop the per-partner equivalents)

**Interfaces:**
- Consumes: `GET /partnerbrands` (Task 1); `PartnerBrand` type (`admin/src/features/partners/types/partnerBrands.ts`, unchanged).
- Produces: `getAllPartnerBrands(): Promise<PartnerBrand[]>`; `PartnersRepository.getCachedAllBrands(): Promise<PartnerBrand[]>`; `PartnersRepository.syncAllBrandsWithServer(): Promise<PartnerBrand[]>` — Task 4's `PartnersProvider` calls these directly.

- [ ] **Step 1: Add the API call, remove the now-dead per-partner one**

In `admin/src/features/partners/api/partnerBrands.ts`, replace the existing `getPartnerBrands` function (lines 19-21):
```ts
export async function getPartnerBrands(partnerId: string): Promise<PartnerBrand[]> {
  return fetchWithRefresh<PartnerBrand[]>(`${PARTNERS_ENDPOINT}/${partnerId}/brands`, "GET");
}
```
with:
```ts
export async function getAllPartnerBrands(): Promise<PartnerBrand[]> {
  return fetchWithRefresh<PartnerBrand[]>(`${BRANDS_ENDPOINT}`, "GET");
}
```
This is a straight replacement, not an addition — `getPartnerBrands(partnerId)` has exactly one caller in the whole codebase (`PartnersRepository.syncBrandsWithServer`), which this task's Step 4 removes, so the per-partner version becomes dead code the moment this plan lands. Leave the `PARTNERS_ENDPOINT` constant in place — `createPartnerBrand` (further down in the same file) still builds its URL from it.

- [ ] **Step 2: Remove the now-dead per-partner cache helpers**

In `admin/src/features/partners/storage/partnerBrandsStorage.ts`, delete the `getCachedPartnerBrandsByPartnerID` function (lines 37-41) and the `deleteCachedPartnerBrandsByPartnerID` function (lines 53-63). Leave `cachePartnerBrand`, `cachePartnerBrands`, `listCachedPartnerBrands`, `deleteCachedPartnerBrandByID`, and `deleteCachedPartnerBrands` untouched — they're still used (the last two are about to gain their first caller).

- [ ] **Step 3: Update the storage barrel**

`admin/src/features/partners/storage/index.ts` becomes:

```ts
export {
  cachePartner,
  cachePartners,
  listCachedPartners,
  getCachedPartnerByID,
  deleteCachedPartnerByID,
  deleteCachedPartners
} from './partnerStorage';

export {
  cachePartnerBrand,
  cachePartnerBrands,
  listCachedPartnerBrands,
  deleteCachedPartnerBrandByID,
  deleteCachedPartnerBrands
} from './partnerBrandsStorage';
```

- [ ] **Step 4: Rewrite the repository's brand read/sync methods**

In `admin/src/features/partners/repository.ts`, replace the `getCachedBrandsByPartnerID` line (line 22) with:

```ts
  getCachedAllBrands: () => brandCache.listCachedPartnerBrands(),
```

And replace the `syncBrandsWithServer` method (lines 85-94) with:

```ts
  async syncAllBrandsWithServer(): Promise<PartnerBrand[]> {
    const brands = await api.getAllPartnerBrands();

    await brandCache.deleteCachedPartnerBrands();
    if (brands.length > 0) {
      await brandCache.cachePartnerBrands(brands);
    }

    return brands;
  },
```

- [ ] **Step 5: Typecheck**

Run: `cd admin && npx tsc -b --noEmit`
Expected: fails right now — `PartnersProvider.tsx` still calls `PartnersRepository.getCachedBrandsByPartnerID`/`syncBrandsWithServer`, which no longer exist. That's expected; Task 4 fixes it. Confirm the *only* errors are in `PartnersProvider.tsx` referencing these two removed methods (nothing else should break).

- [ ] **Step 6: Commit**

```bash
git add admin/src/features/partners/api/partnerBrands.ts admin/src/features/partners/storage/partnerBrandsStorage.ts admin/src/features/partners/storage/index.ts admin/src/features/partners/repository.ts
git commit -m "feat(admin): add global getAllPartnerBrands data layer"
```

---

### Task 4: Admin — `PartnersProvider`/`PartnersContext` global brand state

**Files:**
- Modify: `admin/src/features/partners/context/PartnersContext.ts`
- Modify: `admin/src/features/partners/context/PartnersProvider.tsx`
- Modify: `admin/src/features/auth/components/SignIn.test.tsx`
- Modify: `admin/src/features/auth/components/ProfilePage.test.tsx`
- Modify: `admin/src/features/cultivars/components/CultivarsTable.test.tsx`
- Modify: `admin/src/features/users/components/UsersTable.test.tsx`
- Modify: `admin/src/features/partners/components/PartnersGrid.test.tsx`

**Interfaces:**
- Consumes: `PartnersRepository.getCachedAllBrands`/`syncAllBrandsWithServer` (Task 3).
- Produces: `usePartners()` now returns `allBrands: PartnerBrand[]` (global, no longer scoped) instead of `brands`/`selectedPartnerId`/`setSelectedPartnerId`/`brandsCount`; `createBrand(partnerId: string, data: CreatePartnerBrandRequest): Promise<void>` (partner is now an explicit argument, not implicit context state). Tasks 5 and 6 consume this exact shape.

- [ ] **Step 1: Rewrite `PartnersContext.ts`**

Replace the whole file:

```ts
import { createContext, useContext } from "react";
import type {
  PartnerResponse,
  PartnerBrand,
  CreatePartnerRequest,
  UpdatePartnerRequest,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
  DefaultBrsBrandInfo,
} from "@/features/partners";

interface PartnersContextType {
  // Partners State
  partners: PartnerResponse[];
  partnersCount: number;

  // Brands State (global, across every partner)
  allBrands: PartnerBrand[];

  // Global Domain State
  isLoading: boolean;
  isBrandsLoading: boolean;
  error: Error | string | null;

  // Partner Mutations
  create: (data: CreatePartnerRequest) => Promise<void>;
  update: (id: string, data: UpdatePartnerRequest) => Promise<void>;
  remove: (id: string) => Promise<void>;
  refetch: () => Promise<void>;

  // Partner Brand Mutations
  createBrand: (partnerId: string, data: CreatePartnerBrandRequest) => Promise<void>;
  updateBrand: (id: string, data: UpdatePartnerBrandRequest) => Promise<void>;
  removeBrand: (id: string) => Promise<void>;
  refetchBrands: () => Promise<void>;
  suggestBrandCode: () => Promise<string>;
  getDefaultBrsBrandInfo: () => Promise<DefaultBrsBrandInfo | null>;
}

export const PartnersContext = createContext<PartnersContextType>({
  partners: [],
  partnersCount: 0,
  allBrands: [],
  isLoading: true,
  isBrandsLoading: false,
  error: null,

  // Placeholder stubs for mutations
  create: async () => {},
  update: async () => {},
  remove: async () => {},
  refetch: async () => {},
  createBrand: async () => {},
  updateBrand: async () => {},
  removeBrand: async () => {},
  refetchBrands: async () => {},
  suggestBrandCode: async () => "",
  getDefaultBrsBrandInfo: async () => null,
});

export const usePartners = () => useContext(PartnersContext);
```

- [ ] **Step 2: Rewrite `PartnersProvider.tsx`**

Replace the whole file:

```tsx
import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
import {
  type PartnerResponse,
  type PartnerBrand,
  type CreatePartnerRequest,
  type UpdatePartnerRequest,
  type CreatePartnerBrandRequest,
  type UpdatePartnerBrandRequest,
  PartnersContext,
  PartnersRepository
} from "@/features/partners";

export function PartnersProvider({ children }: { children: ReactNode }) {
  const [partners, setPartners] = useState<PartnerResponse[]>([]);
  const [allBrands, setAllBrands] = useState<PartnerBrand[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isBrandsLoading, setIsBrandsLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | string | null>(null);
  const { lastEvent } = useEvents();
  const { isAuthenticated } = useAuth();

  // Unified background sync trigger (partners list)
  const runBackgroundSync = useCallback(async () => {
    try {
      const updatedPartners = await PartnersRepository.syncPartnersWithServer();
      setPartners(updatedPartners);
      setError(null);
    } catch (err) {
      console.error("[PartnersProvider] Sync failed background task", err);
      setError(err instanceof Error ? err : "Falha ao sincronizar parceiros.");
    }
  }, []);

  // Background sync trigger (every brand, across every partner)
  const runBrandsSync = useCallback(async () => {
    try {
      const updatedBrands = await PartnersRepository.syncAllBrandsWithServer();
      setAllBrands(updatedBrands);
    } catch (err) {
      console.error("[PartnersProvider] Brands sync failed background task", err);
    }
  }, []);

  // Initial Bootstrap Lifecycle
  useEffect(() => {
    // Runs again once login completes: mounted once at app root, so without this
    // guard+dependency the first (pre-login) fetch would never retry, since
    // sign-in is a client-side nav that never remounts this provider.
    if (!isAuthenticated) return;

    let isMounted = true;

    const boot = async () => {
      setIsLoading(true);
      setIsBrandsLoading(true);

      // Load local cache instantly for instantaneous rendering
      const [cachedPartners, cachedBrands] = await Promise.all([
        PartnersRepository.getCachedPartners(),
        PartnersRepository.getCachedAllBrands(),
      ]);
      if (isMounted && cachedPartners.length > 0) {
        setPartners(cachedPartners);
        setIsLoading(false);
      }
      if (isMounted && cachedBrands.length > 0) {
        setAllBrands(cachedBrands);
        setIsBrandsLoading(false);
      }

      // Perform silent background update
      await Promise.all([runBackgroundSync(), runBrandsSync()]);
      if (isMounted) {
        setIsLoading(false);
        setIsBrandsLoading(false);
      }
    };

    void boot();
    return () => { isMounted = false; };
  }, [runBackgroundSync, runBrandsSync, isAuthenticated]);

  // Real-time Update Lifecycle (SSE Listener)
  useEffect(() => {
    if (!lastEvent) return;

    if (lastEvent.entity === "partners") {
      void runBackgroundSync();
    }

    if (lastEvent.entity === "partner_brands") {
      void runBrandsSync();
    }
  }, [lastEvent, runBackgroundSync, runBrandsSync]);

  // API Call abstractions mapped directly into context values
  const create = async (data: CreatePartnerRequest) => {
    const fresh = await PartnersRepository.createPartner(data);
    setPartners(prev => [...prev, fresh]);
  };

  const update = async (id: string, data: UpdatePartnerRequest) => {
    const updated = await PartnersRepository.updatePartner(id, data);
    setPartners(prev => prev.map(p => p.id === id ? updated : p));
  };

  const remove = async (id: string) => {
    await PartnersRepository.deletePartner(id);
    setPartners(prev => prev.filter(p => p.id !== id));
  };

  const createBrand = async (partnerId: string, data: CreatePartnerBrandRequest) => {
    const fresh = await PartnersRepository.createPartnerBrand(partnerId, data);
    setAllBrands(prev => [...prev, fresh]);
  };

  const updateBrand = async (id: string, data: UpdatePartnerBrandRequest) => {
    const updated = await PartnersRepository.updatePartnerBrand(id, data);
    setAllBrands(prev => prev.map(b => b.id === id ? updated : b));
  };

  const removeBrand = async (id: string) => {
    await PartnersRepository.deletePartnerBrand(id);
    setAllBrands(prev => prev.filter(b => b.id !== id));
  };

  const suggestBrandCode = async () => PartnersRepository.suggestPartnerBrandCode();

  const getDefaultBrsBrandInfo = async () => PartnersRepository.getDefaultBrsBrandInfo();

  return (
    <PartnersContext.Provider
      value={{
        partners, partnersCount: partners.length,
        allBrands,
        isLoading, isBrandsLoading, error,
        create, update, remove, refetch: runBackgroundSync,
        createBrand, updateBrand, removeBrand,
        refetchBrands: runBrandsSync,
        suggestBrandCode,
        getDefaultBrsBrandInfo,
      }}
    >
      {children}
    </PartnersContext.Provider>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `cd admin && npx tsc -b --noEmit`
Expected: errors confined to `PartnerBrandsDialog.tsx` — it calls `usePartners()` and destructures the now-removed `brands`/`setSelectedPartnerId`, and calls `createBrand(data)` with one argument where the signature now requires two. (`PartnerBrandFormDialog.tsx` doesn't call `usePartners()` at all — it's pure props — so it won't error until Task 6 gives it new required props.) That's expected; Task 5 deletes `PartnerBrandsDialog.tsx` entirely. Confirm no *other* file has new errors.

- [ ] **Step 4: Add the missing mock stub to the four unrelated test files**

`PartnersProvider` now calls `PartnersRepository.syncAllBrandsWithServer()` → `api.getAllPartnerBrands()` unconditionally at boot for *every* authenticated render, not just brand-related ones. These four files mock `@/features/partners/api` with only `getPartners` — add `getAllPartnerBrands: vi.fn().mockResolvedValue([])` so the sync resolves cleanly instead of throwing "not a function" (silently caught today, but still wrong and noisy).

In `admin/src/features/auth/components/SignIn.test.tsx`:
```ts
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
}))
```

In `admin/src/features/auth/components/ProfilePage.test.tsx`:
```ts
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
}))
```

In `admin/src/features/cultivars/components/CultivarsTable.test.tsx`:
```ts
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
}))
```

In `admin/src/features/users/components/UsersTable.test.tsx`:
```ts
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
}))
```

- [ ] **Step 5: Update `PartnersGrid.test.tsx`'s api mock**

In `admin/src/features/partners/components/PartnersGrid.test.tsx:40-52`, replace the `vi.mock('@/features/partners/api', ...)` block with:

```ts
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getPartnerByID: vi.fn(),
    createPartner: createPartnerMock,
    updatePartner: updatePartnerMock,
    deletePartner: deletePartnerMock,
    getPartnerBrandByID: vi.fn(),
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
    createPartnerBrand: vi.fn(),
    updatePartnerBrand: vi.fn(),
    deletePartnerBrand: vi.fn(),
    suggestPartnerBrandCode: vi.fn(),
}))
```

- [ ] **Step 6: Run the full admin test suite**

Run: `cd admin && npm test`
Expected: all existing tests pass (SignIn, ProfilePage, CultivarsTable, UsersTable, PartnersGrid).

- [ ] **Step 7: Commit**

```bash
git add admin/src/features/partners/context/PartnersContext.ts admin/src/features/partners/context/PartnersProvider.tsx admin/src/features/auth/components/SignIn.test.tsx admin/src/features/auth/components/ProfilePage.test.tsx admin/src/features/cultivars/components/CultivarsTable.test.tsx admin/src/features/users/components/UsersTable.test.tsx admin/src/features/partners/components/PartnersGrid.test.tsx
git commit -m "feat(admin): make PartnersProvider's brand state global"
```

---

### Task 5: Admin — retire `PartnerBrandsDialog`, link from `PartnersGrid` instead

**Files:**
- Delete: `admin/src/features/partners/components/PartnerBrandsDialog.tsx`
- Modify: `admin/src/features/partners/components/index.ts` (drop its export)
- Modify: `admin/src/features/partners/components/PartnersGrid.tsx`

**Interfaces:**
- Consumes: nothing yet — the rewired button navigates to `/brands?partner=<id>` as a plain string. That route doesn't exist until Task 7, but a `navigate()` call has no compile-time dependency on the route being registered, so doing this now (right after Task 4 breaks this dialog) avoids leaving `PartnerBrandsDialog.tsx` broken-but-present for two more tasks.
- Produces: nothing new — this task only removes dead code and rewires one click handler.

- [ ] **Step 1: Delete the dialog and drop its barrel export**

```bash
git rm admin/src/features/partners/components/PartnerBrandsDialog.tsx
```

`admin/src/features/partners/components/index.ts` becomes:
```ts
export * from "./PartnersGrid";
export * from "./PartnerDialog";
export * from "./PartnerBrandFormDialog";
```

- [ ] **Step 2: Rewire the "Brands" button on each partner card**

In `admin/src/features/partners/components/PartnersGrid.tsx`, add the router import:
```tsx
import { useNavigate } from "react-router-dom";
```

Remove the `PartnerBrandsDialog` import from the `@/features/partners` import block (it currently reads):
```ts
import {
  type PartnerResponse,
  type PartnerSubmitData,
  usePartners,
  PartnerDialog,
  PartnerBrandsDialog
} from "@/features/partners";
```
becomes:
```ts
import {
  type PartnerResponse,
  type PartnerSubmitData,
  usePartners,
  PartnerDialog,
} from "@/features/partners";
```

Inside `PartnersGrid`, add `const navigate = useNavigate();` right after the `useLanguage()`/`usePartners()` destructuring, and remove the two brands-dialog state variables and the `handleOpenBrands` function:
```ts
    const [brandsDialogOpen, setBrandsDialogOpen] = useState(false);
    const [brandsPartner, setBrandsPartner] = useState<PartnerResponse | null>(null);
```
and:
```ts
    const handleOpenBrands = (partner: PartnerResponse) => {
        setBrandsPartner(partner);
        setBrandsDialogOpen(true);
    };
```
are both deleted.

Change the "Brands" `IconButton`'s `onClick`:
```tsx
                                                        onClick={() => handleOpenBrands(partner)}
```
to:
```tsx
                                                        onClick={() => navigate(`/brands?partner=${partner.id}`)}
```

Remove the `<PartnerBrandsDialog .../>` block at the bottom of the component (right after `<PartnerDialog ... />`):
```tsx
            <PartnerBrandsDialog
                open={brandsDialogOpen}
                partner={brandsPartner}
                onClose={() => setBrandsDialogOpen(false)}
                onChange={refetch}
            />
```

- [ ] **Step 3: Typecheck**

Run: `cd admin && npx tsc -b --noEmit`
Expected: clean, no errors anywhere — this was the only file left broken by Task 4's context changes, and it's fixed now (`PartnerBrandFormDialog.tsx` isn't touched until Task 6, and has no other consumer yet).

- [ ] **Step 4: Run the full admin test suite**

Run: `cd admin && npm test`
Expected: all tests pass, including the existing `PartnersGrid.test.tsx` create→update→delete cycle (it never exercised the Brands button, so this rewiring doesn't touch it).

- [ ] **Step 5: Commit**

```bash
git add -A admin/src/features/partners/components
git commit -m "refactor(admin): retire PartnerBrandsDialog, link Partners to Brands page"
```

---

### Task 6: Admin — `PartnerBrandFormDialog` gains a partner picker

**Files:**
- Modify: `admin/src/features/partners/components/PartnerBrandFormDialog.tsx`

**Interfaces:**
- Consumes: `usePartners().partners: PartnerResponse[]` (already existed); Task 4's `createBrand(partnerId, data)` shape (consumed by Task 7's `BrandsGrid`, not by this file directly — this file just needs to *emit* `partner_id` on submit).
- Produces: `PartnerBrandSubmitData` gains a required `partner_id: string` field; `Props` gains `partners: PartnerResponse[]` and `defaultPartnerId?: string`. Task 7's `BrandsGrid` passes both.

- [ ] **Step 1: Add `PartnerResponse` to the type import and `NativeSelect` to the Chakra import**

At the top of `admin/src/features/partners/components/PartnerBrandFormDialog.tsx`, change:

```ts
import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Box,
    Image,
    Text,
    Icon,
    HStack,
    IconButton,
    Skeleton,
    Checkbox,
    Switch,
    Separator,
} from "@chakra-ui/react";
```
to:
```ts
import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Box,
    Image,
    Text,
    Icon,
    HStack,
    IconButton,
    Skeleton,
    Checkbox,
    Switch,
    Separator,
    NativeSelect,
} from "@chakra-ui/react";
```

And change:
```ts
import { type PartnerBrand, type DefaultBrsBrandInfo } from "@/features/partners";
```
to:
```ts
import { type PartnerBrand, type PartnerResponse, type DefaultBrsBrandInfo } from "@/features/partners";
```

- [ ] **Step 2: Add `partner_id` to `PartnerBrandSubmitData` and the two new props**

Change:
```ts
export interface PartnerBrandSubmitData extends BrandFormData {
    logo?: File;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

interface Props {
    open: boolean;
    brand?: PartnerBrand | null;
    onClose: () => void;
    onChange: () => void;
    onSubmit: (data: PartnerBrandSubmitData) => Promise<void>;
    onSuggestCode: () => Promise<string>;
    onGetDefaultBrsBrandInfo: () => Promise<DefaultBrsBrandInfo | null>;
}
```
to:
```ts
export interface PartnerBrandSubmitData extends BrandFormData {
    partner_id: string;
    logo?: File;
    can_sell_brs?: boolean;
    is_default_brs_brand?: boolean;
}

interface Props {
    open: boolean;
    brand?: PartnerBrand | null;
    partners: PartnerResponse[];
    defaultPartnerId?: string;
    onClose: () => void;
    onChange: () => void;
    onSubmit: (data: PartnerBrandSubmitData) => Promise<void>;
    onSuggestCode: () => Promise<string>;
    onGetDefaultBrsBrandInfo: () => Promise<DefaultBrsBrandInfo | null>;
}
```

- [ ] **Step 3: Destructure the new props and add `partnerId` state**

Change:
```ts
export function PartnerBrandFormDialog({
    open,
    brand,
    onClose,
    onChange,
    onSubmit,
    onSuggestCode,
    onGetDefaultBrsBrandInfo,
}: Props) {
```
to:
```ts
export function PartnerBrandFormDialog({
    open,
    brand,
    partners,
    defaultPartnerId,
    onClose,
    onChange,
    onSubmit,
    onSuggestCode,
    onGetDefaultBrsBrandInfo,
}: Props) {
```

Right after `const [form, setForm] = useState<BrandFormData>(EMPTY_FORM);`, add:
```ts
    const [partnerId, setPartnerId] = useState("");
```

- [ ] **Step 4: Initialize `partnerId` in the existing `open`/`brand` effect**

In the `useEffect(() => { if (!open) return; ... }, [brand, open, onSuggestCode, onGetDefaultBrsBrandInfo, t]);` effect, right after `setDefaultBrsBrandInfo(null);`, add:
```ts
        setPartnerId(brand ? brand.partner_id : (defaultPartnerId ?? ""));
```
Add `defaultPartnerId` to that effect's dependency array:
```ts
    }, [brand, open, onSuggestCode, onGetDefaultBrsBrandInfo, t, defaultPartnerId]);
```
(This single line replaces needing separate `if (brand) {...} else {...}` edits — the two existing branches already set every other field; this one line above both of them covers both cases before they run.)

- [ ] **Step 5: Require `partnerId` in `isValid`**

Change:
```ts
    const isValid =
        form.name.trim() !== "" &&
        form.code.length === 4 &&
        (isEdit || !!logoFile);
```
to:
```ts
    const isValid =
        form.name.trim() !== "" &&
        form.code.length === 4 &&
        partnerId !== "" &&
        (isEdit || !!logoFile);
```

- [ ] **Step 6: Include `partner_id` in the submit payload**

Change:
```ts
            await onSubmit({
                ...form,
                logo: logoFile ?? undefined,
                can_sell_brs: canSellBrs,
                is_default_brs_brand: isDefaultBrsBrand,
            });
```
to:
```ts
            await onSubmit({
                ...form,
                partner_id: partnerId,
                logo: logoFile ?? undefined,
                can_sell_brs: canSellBrs,
                is_default_brs_brand: isDefaultBrsBrand,
            });
```
Add `partnerId` to that `handleSubmit` callback's dependency array (it currently reads `[form, logoFile, isValid, canSellBrs, isDefaultBrsBrand, onSubmit, onClose, onChange]` — add `partnerId`).

- [ ] **Step 7: Add the picker UI as the first field in the form**

Right after the opening `<Stack gap={4}>` in `Dialog.Body` (before the existing name `Skeleton`/`Field.Root` block), add:

```tsx
                            <Skeleton loading={isInitializing}>
                                <Field.Root>
                                    <Field.Label>{t('partnersBrandFormDialog.partnerLabel')}</Field.Label>
                                    <NativeSelect.Root disabled={isEdit}>
                                        <NativeSelect.Field
                                            value={partnerId}
                                            onChange={(e) => setPartnerId(e.target.value)}
                                        >
                                            <option value="" disabled>—</option>
                                            {partners.map((p) => (
                                                <option key={p.id} value={p.id}>{p.name}</option>
                                            ))}
                                        </NativeSelect.Field>
                                        <NativeSelect.Indicator />
                                    </NativeSelect.Root>
                                </Field.Root>
                            </Skeleton>

```

- [ ] **Step 8: Typecheck**

Run: `cd admin && npx tsc -b --noEmit`
Expected: clean — `PartnerBrandsDialog.tsx` (the only file that used to pass `PartnerBrandFormDialog` without the two new required props) was already deleted in Task 5, and `BrandsGrid` (Task 7's `PartnerBrandFormDialog` consumer) doesn't exist yet, so nothing currently constructs this component at all.

- [ ] **Step 9: Commit**

```bash
git add admin/src/features/partners/components/PartnerBrandFormDialog.tsx
git commit -m "feat(admin): add partner picker to PartnerBrandFormDialog"
```

---

### Task 7: Admin — new `BrandsGrid` page, nav item, and route

**Files:**
- Create: `admin/src/features/partners/components/BrandsGrid.tsx`
- Modify: `admin/src/features/partners/components/index.ts` (export it)
- Modify: `admin/src/constants/navigation.ts` (nav item)
- Modify: `admin/src/App.tsx` (route)

**Interfaces:**
- Consumes: `usePartners()` → `partners`, `allBrands`, `isBrandsLoading`, `error`, `createBrand(partnerId, data)`, `updateBrand(id, data)`, `removeBrand(id)`, `refetchBrands()`, `suggestBrandCode()`, `getDefaultBrsBrandInfo()` (Task 4); `PartnerBrandFormDialog` with its new `partners`/`defaultPartnerId` props (Task 6); `useImageURLs` (`@/features/images`, unchanged); `ErrorState`/`LoadingSpinner`/`SearchBar`/`TablePagination` (`@/components/common`, unchanged).
- Produces: route `/brands`; nav item `nav.brands`. Task 5's `PartnersGrid` link (`/brands?partner=<id>`) starts actually resolving to something once this route exists.

- [ ] **Step 1: Create `BrandsGrid.tsx`**

```tsx
import { useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
    Box,
    Flex,
    Text,
    Button,
    IconButton,
    Image,
    SimpleGrid,
    HStack,
    Separator,
    Heading,
    NativeSelect,
} from "@chakra-ui/react";
import { LuTrash2, LuPencil, LuImageOff } from "react-icons/lu";
import { MdAdd, MdOutlineListAlt } from "react-icons/md";
import { ErrorState, LoadingSpinner, SearchBar, TablePagination } from "@/components/common";
import { toaster } from "@/components/ui";
import {
    type PartnerBrand,
    type PartnerBrandSubmitData,
    usePartners,
    PartnerBrandFormDialog,
} from "@/features/partners";
import { useImageURLs } from "@/features/images";
import { useLanguage } from "@/i18n";

const PAGE_SIZE = 12;

function BrandLogo({ name, url }: { name: string; url: string | undefined }) {
    if (!url) {
        return (
            <Box color={{ _light: "gray.300", _dark: "gray.600" }} fontSize="24px">
                <LuImageOff />
            </Box>
        );
    }
    return <Image src={url} alt={name} maxH="48px" maxW="80px" objectFit="contain" />;
}

export function BrandsGrid() {
    const { t } = useLanguage();
    const {
        partners,
        allBrands,
        isBrandsLoading: isLoading,
        error,
        createBrand,
        updateBrand,
        removeBrand,
        refetchBrands: refetch,
        suggestBrandCode,
        getDefaultBrsBrandInfo,
    } = usePartners();

    const [searchParams, setSearchParams] = useSearchParams();
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [formOpen, setFormOpen] = useState(false);
    const [editingBrand, setEditingBrand] = useState<PartnerBrand | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const partnerFilter = searchParams.get("partner") ?? "";

    const setPartnerFilter = (id: string) => {
        setPage(1);
        setSearchParams(id ? { partner: id } : {});
    };

    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

    const filtered: PartnerBrand[] = allBrands.filter((b) => {
        if (partnerFilter && b.partner_id !== partnerFilter) return false;
        const partnerName = partnersById.get(b.partner_id)?.name ?? "";
        const term = search.toLowerCase();
        return (
            b.name.toLowerCase().includes(term) ||
            b.code.toLowerCase().includes(term) ||
            partnerName.toLowerCase().includes(term)
        );
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    // Resolve every visible brand's logo, and every visible brand's partner's
    // logo, in two batched requests rather than one request per card.
    const logoUrls = useImageURLs(paginated.map((b) => b.logo_image_id));
    const partnerLogoUrls = useImageURLs(paginated.map((b) => partnersById.get(b.partner_id)?.logo_image_id));

    const handleAdd = () => { setEditingBrand(null); setFormOpen(true); };
    const handleEdit = (brand: PartnerBrand) => { setEditingBrand(brand); setFormOpen(true); };

    const handleFormSubmit = async (data: PartnerBrandSubmitData) => {
        try {
            if (editingBrand) {
                await updateBrand(editingBrand.id, data);
                toaster.create({
                    title: t('partnersBrandsDialog.updatedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } else {
                if (!data.logo) {
                    throw new Error(t('partnersBrandsDialog.logoRequiredError'));
                }
                await createBrand(data.partner_id, { ...data, logo: data.logo });
                toaster.create({
                    title: t('partnersBrandsDialog.addedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }
            refetch();
        } catch (err) {
            const message = err instanceof Error ? err.message : null;
            const knownErrors: Record<string, string> = {
                "brand code already in use": t('partnersBrandsDialog.codeInUseError'),
            };
            toaster.create({
                title: editingBrand
                    ? t('partnersBrandsDialog.updateErrorToast')
                    : t('partnersBrandsDialog.addErrorToast'),
                description: (message && knownErrors[message]) ?? t('partnersBrandsDialog.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleDeleteClick = async (id: string) => {
        if (deletingId === id) {
            try {
                await removeBrand(id);
                setDeletingId(null);
                toaster.create({
                    title: t('partnersBrandsDialog.removedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } catch {
                setDeletingId(null);
                toaster.create({
                    title: t('partnersBrandsDialog.removeErrorToast'),
                    type: "error",
                    duration: 4000,
                    closable: true,
                });
            }
        } else {
            setDeletingId(id);
        }
    };

    return (
        <>
            <Box flex="1" minH="100vh" bg="bg">
                <Box px={{ base: 4, md: 8 }} py={{ base: 5, md: 8 }}>
                    {isLoading ? (
                        <LoadingSpinner />
                    ) : error ? (
                        <ErrorState message={t('brands.loadError')} onRetry={refetch} />
                    ) : (
                        <>
                            <Flex
                              direction={{ base: "column", md: "row" }}
                              justify="space-between"
                              align={{ base: "flex-start", md: "center" }}
                              gap={3}
                              mb={{ base: 5, md: 8 }}
                            >
                              <Heading fontSize={{ base: "xl", md: "2xl" }} fontWeight="700" color="text">
                                {t('brands.pageTitle')}
                              </Heading>
                            </Flex>

                            <Flex align="center" gap={2} mb={6} wrap="wrap">
                                <Box flex="1" minW="200px">
                                    <SearchBar
                                        value={search}
                                        placeholder={t('brands.searchPlaceholder')}
                                        onChange={(val) => { setSearch(val); setPage(1); }}
                                    />
                                </Box>

                                <NativeSelect.Root w="auto" minW="180px">
                                    <NativeSelect.Field
                                        value={partnerFilter}
                                        onChange={(e) => setPartnerFilter(e.target.value)}
                                        aria-label={t('brands.partnerFilterLabel')}
                                    >
                                        <option value="">{t('brands.allPartnersOption')}</option>
                                        {partners.map((p) => (
                                            <option key={p.id} value={p.id}>{p.name}</option>
                                        ))}
                                    </NativeSelect.Field>
                                    <NativeSelect.Indicator />
                                </NativeSelect.Root>

                                <Button
                                    bg={{ _light: "pasture.500", _dark: "pasture.400" }}
                                    color={{ _light: "white", _dark: "gray.900" }}
                                    size="md"
                                    fontWeight="600"
                                    flexShrink={0}
                                    _hover={{ bg: { _light: "pasture.600", _dark: "pasture.300" } }}
                                    onClick={handleAdd}
                                >
                                    <MdAdd />
                                    <Box as="span" display={{ base: "none", sm: "inline" }}>
                                        {t('partnersBrandsDialog.addButton')}
                                    </Box>
                                </Button>
                            </Flex>

                            {paginated.length === 0 ? (
                                <Flex direction="column" align="center" justify="center" py={20} gap={3}>
                                    <Box color={{ _light: "pasture.300", _dark: "pasture.700" }} fontSize="40px"><MdOutlineListAlt /></Box>
                                    <Text color="muted" fontSize="sm">{t('brands.emptyState')}</Text>
                                </Flex>
                            ) : (
                                <SimpleGrid columns={{ base: 1, sm: 2, md: 3, lg: 4 }} gap={4}>
                                    {paginated.map((brand) => {
                                        const partner = partnersById.get(brand.partner_id);
                                        return (
                                            <Box
                                                key={brand.id}
                                                bg="surface"
                                                border="1px solid"
                                                borderColor="border"
                                                borderRadius="2xl"
                                                overflow="hidden"
                                                display="flex"
                                                flexDirection={{ base: "row", sm: "column" }}
                                                transition="box-shadow 0.15s, border-color 0.15s"
                                                _hover={{ shadow: "md", borderColor: { _light: "pasture.200", _dark: "pasture.700" } }}
                                            >
                                                <Flex
                                                    align="center"
                                                    justify="center"
                                                    bg="border"
                                                    w={{ base: "90px", sm: "auto" }}
                                                    h={{ base: "auto", sm: "100px" }}
                                                    p={3}
                                                    borderBottom={{ base: "none", sm: "1px solid" }}
                                                    borderRight={{ base: "1px solid", sm: "none" }}
                                                    borderColor="border"
                                                    flexShrink={0}
                                                >
                                                    <BrandLogo name={brand.name} url={logoUrls[brand.logo_image_id]} />
                                                </Flex>

                                                <Flex direction="column" flex="1" minW={0}>
                                                    <Box p={{ base: 3, sm: 4 }} flex="1" display="flex" flexDirection="column" gap={1}>
                                                        <Text fontSize="sm" fontWeight="600" color="text" lineClamp={1}>
                                                            {brand.name}
                                                        </Text>

                                                        <Text fontSize="xs" color="muted" fontFamily="mono" letterSpacing="0.1em">
                                                            {brand.code}
                                                        </Text>

                                                        {partner && (
                                                            <HStack gap={1.5} mt={1}>
                                                                <Box
                                                                    w="16px" h="16px" flexShrink={0}
                                                                    borderRadius="sm" overflow="hidden"
                                                                    bg="border" display="flex" alignItems="center" justifyContent="center"
                                                                >
                                                                    <Image
                                                                        src={partnerLogoUrls[partner.logo_image_id]}
                                                                        alt={partner.name}
                                                                        w="full" h="full" objectFit="contain"
                                                                    />
                                                                </Box>
                                                                <Text fontSize="xs" color="muted" lineClamp={1}>
                                                                    {partner.name}
                                                                </Text>
                                                            </HStack>
                                                        )}

                                                        <HStack gap={1} mt={1} wrap="wrap">
                                                            {brand.can_sell_brs && (
                                                                <Box
                                                                    px={2} py={0.5} borderRadius="full"
                                                                    bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                                                                    color={{ _light: "pasture.700", _dark: "pasture.300" }}
                                                                    fontSize="xs" fontWeight="600"
                                                                >
                                                                    {t('brands.brsBadge')}
                                                                </Box>
                                                            )}
                                                            {brand.is_default_brs_brand && (
                                                                <Box
                                                                    px={2} py={0.5} borderRadius="full"
                                                                    bg={{ _light: "warning.50", _dark: "warning.900" }}
                                                                    color={{ _light: "warning.700", _dark: "warning.300" }}
                                                                    fontSize="xs" fontWeight="600"
                                                                >
                                                                    {t('brands.defaultBrsBadge')}
                                                                </Box>
                                                            )}
                                                        </HStack>
                                                    </Box>

                                                    <Separator borderColor="border" />
                                                    <HStack px={{ base: 2, sm: 3 }} py={{ base: 1.5, sm: 2 }} gap={1}>
                                                        <IconButton
                                                            size="xs" variant="ghost" color="muted"
                                                            borderRadius="md" aria-label={t('partnersBrandsDialog.editAria')}
                                                            flex="1"
                                                            _hover={{ color: { _light: "pasture.700", _dark: "pasture.300" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                            onClick={() => handleEdit(brand)}
                                                        >
                                                            <LuPencil />
                                                        </IconButton>

                                                        <Button
                                                            size="xs"
                                                            variant="ghost"
                                                            borderRadius="md"
                                                            flex="1"
                                                            fontWeight="500"
                                                            color={deletingId === brand.id ? "white" : "muted"}
                                                            bg={deletingId === brand.id ? "red.500" : "transparent"}
                                                            _hover={{
                                                                color: deletingId === brand.id ? "white" : { _light: "red.500", _dark: "red.400" },
                                                                bg: deletingId === brand.id ? "red.600" : { _light: "red.50", _dark: "red.900" },
                                                            }}
                                                            onClick={() => handleDeleteClick(brand.id)}
                                                            onBlur={() => setDeletingId(null)}
                                                        >
                                                            {deletingId === brand.id ? t('partners.confirmButton') : <LuTrash2 />}
                                                        </Button>
                                                    </HStack>
                                                </Flex>
                                            </Box>
                                        );
                                    })}
                                </SimpleGrid>
                            )}

                            <TablePagination
                                page={page}
                                totalPages={totalPages}
                                totalRecords={filtered.length}
                                pageSize={PAGE_SIZE}
                                onPageChange={setPage}
                            />
                        </>
                    )}
                </Box>
            </Box>

            <PartnerBrandFormDialog
                open={formOpen}
                brand={editingBrand}
                partners={partners}
                defaultPartnerId={partnerFilter || undefined}
                onClose={() => setFormOpen(false)}
                onChange={refetch}
                onSubmit={handleFormSubmit}
                onSuggestCode={suggestBrandCode}
                onGetDefaultBrsBrandInfo={getDefaultBrsBrandInfo}
            />
        </>
    );
}
```

- [ ] **Step 2: Export it from the components barrel**

`admin/src/features/partners/components/index.ts` (Task 5 already dropped the `PartnerBrandsDialog` line) becomes:
```ts
export * from "./PartnersGrid";
export * from "./PartnerDialog";
export * from "./BrandsGrid";
export * from "./PartnerBrandFormDialog";
```

- [ ] **Step 3: Add the nav item**

In `admin/src/constants/navigation.ts`, add the `LuTags` import and the nav entry:
```ts
import { FiUsers } from 'react-icons/fi';
import { MdOutlineGrass, MdOutlineAccountCircle } from "react-icons/md";
import { LuHandshake, LuTags } from 'react-icons/lu';
import { type IconType } from "react-icons";
import { type DictKey } from "@/i18n";

export interface NavItem {
    labelKey: DictKey;
    path: string;
    icon: IconType;
    section?: string;
}

export const NAV_ITEMS: NavItem[] = [
    { labelKey: "nav.partners", path: "/partners", icon: LuHandshake, section: "management" },
    { labelKey: "nav.brands", path: "/brands", icon: LuTags, section: "management" },
    { labelKey: "nav.cultivars", path: "/cultivars", icon: MdOutlineGrass, section: "management" },
    { labelKey: "nav.users", path: "/users", icon: FiUsers, section: "management" },
    { labelKey: "nav.profile", path: "/profile", icon: MdOutlineAccountCircle, section: "mobile" },
];
```

- [ ] **Step 4: Add the route**

In `admin/src/App.tsx`, add the import and the route:
```tsx
import { PartnersGrid, BrandsGrid } from '@/features/partners'
```
(replacing the existing `import { PartnersGrid } from '@/features/partners'` line)

```tsx
                    <Routes>
                        <Route path="/" element={<Navigate to="/partners" replace />} />
                        <Route path="/partners" element={<PartnersGrid />} />
                        <Route path="/brands" element={<BrandsGrid />} />
                        <Route path="/cultivars" element={<CultivarsTable />} />
                        <Route path="/users" element={<UsersTable />} />
                        <Route path="/profile" element={<ProfilePage />} />
                    </Routes>
```

- [ ] **Step 5: Typecheck**

Run: `cd admin && npx tsc -b --noEmit`
Expected: clean — every prior task in this plan already left the build in a working state (Tasks 5 and 6 dealt with `PartnerBrandsDialog`/`PartnerBrandFormDialog` already), so this task's new page and route are the only change here.

- [ ] **Step 6: Commit**

```bash
git add admin/src/features/partners/components/BrandsGrid.tsx admin/src/features/partners/components/index.ts admin/src/constants/navigation.ts admin/src/App.tsx
git commit -m "feat(admin): add the Brands nav page, route, and grid"
```

---

### Task 8: Admin — `BrandsGrid` tests

**Files:**
- Create: `admin/src/features/partners/components/BrandsGrid.test.tsx`

**Interfaces:**
- Consumes: the full stack built in Tasks 1-7 (route, context, dialog, page). No new production interfaces — this task only adds test coverage.

- [ ] **Step 1: Write the test file**

This codebase's page-level tests (`PartnersGrid.test.tsx`, `CultivarsTable.test.tsx`, `UsersTable.test.tsx`) never mount their page component in isolation — they always log in through the real `<App/>` tree via `loginAs()` (which renders the full provider stack + router, see `admin/src/test/utils.tsx`) and, for any page other than the default `/partners` landing, navigate there by clicking MobileNav's icon-only link (found by `href`, since jsdom doesn't evaluate the responsive CSS that hides MobileNav on desktop, and Sidebar's equivalent items are plain `onClick` divs with no `href` to target — see `CultivarsTable.test.tsx`'s `loginAndGoToCultivars()` for the exact precedent this mirrors). Follow that same shape here rather than rendering `<BrandsGrid/>` standalone — standalone rendering would skip `PartnersProvider`/`AuthProvider`/`LanguageProvider` entirely and crash.

```tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { PartnerResponse, PartnerBrand } from '@/features/partners'
import { screen, userEvent, waitFor, fireEvent, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getAllPartnerBrandsMock,
    createPartnerBrandMock,
    updatePartnerBrandMock,
    deletePartnerBrandMock,
    suggestPartnerBrandCodeMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getAllPartnerBrandsMock: vi.fn(),
    createPartnerBrandMock: vi.fn(),
    updatePartnerBrandMock: vi.fn(),
    deletePartnerBrandMock: vi.fn(),
    suggestPartnerBrandCodeMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    getMe: getMeMock,
}))

vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getPartnerByID: vi.fn(),
    createPartner: vi.fn(),
    updatePartner: vi.fn(),
    deletePartner: vi.fn(),
    getPartnerBrandByID: vi.fn(),
    getAllPartnerBrands: getAllPartnerBrandsMock,
    createPartnerBrand: createPartnerBrandMock,
    updatePartnerBrand: updatePartnerBrandMock,
    deletePartnerBrand: deletePartnerBrandMock,
    suggestPartnerBrandCode: suggestPartnerBrandCodeMock,
    getDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
}))

function authUser(): AuthUserResponse {
    return {
        id: 'user-1',
        email: 'owner@example.com',
        name: 'Owner',
        is_superuser: true,
        avatar_image_id: '',
        created_at: '',
    }
}

function partner(overrides: Partial<PartnerResponse> = {}): PartnerResponse {
    return {
        id: 'partner-1',
        name: 'Acme Seeds',
        slug: 'acme-seeds',
        logo_image_id: '',
        website_url: '',
        description: '',
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        metadata: { brandsCount: 0 },
        ...overrides,
    }
}

function brand(overrides: Partial<PartnerBrand> = {}): PartnerBrand {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        name: 'Nova Safra',
        logo_image_id: '',
        code: '1234',
        can_sell_brs: false,
        is_default_brs_brand: false,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    }
}

let serverPartners: PartnerResponse[] = []
let serverBrands: PartnerBrand[] = []

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    serverPartners = []
    serverBrands = []
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockImplementation(async () => serverPartners)
    getAllPartnerBrandsMock.mockImplementation(async () => serverBrands)
    // PartnerBrandFormDialog unconditionally calls onSuggestCode().then(...)
    // the instant it opens in create mode — a bare, unconfigured vi.fn()
    // returns undefined instead of a Promise there, which crashes with
    // "Cannot read properties of undefined (reading 'then')" the moment the
    // create test opens the dialog.
    suggestPartnerBrandCodeMock.mockResolvedValue('0000')
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])
})

/**
 * Logs in through the real SignIn form, then navigates to /brands via
 * MobileNav's icon-only link (found by href — same technique
 * CultivarsTable.test.tsx uses for /cultivars). MobileNav isn't mounted yet
 * the instant loginAs() resolves, so the href lookup retries.
 */
async function loginAndGoToBrands() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())

    const { container } = await loginAs('owner@example.com', 'password')

    const testUser = userEvent.setup()
    const brandsLink = await waitFor(() => {
        const el = document.querySelector('a[href="/brands"]')
        if (!el) throw new Error('brands nav link not mounted yet')
        return el as HTMLAnchorElement
    })
    fireEvent.click(brandsLink)

    await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'Brands', hidden: true })).toBeInTheDocument(),
    )

    return { container, testUser }
}

describe('BrandsGrid flow', () => {
    it('renders an empty brands grid after login', async () => {
        acceptLegalTerms()
        await loginAndGoToBrands()

        expect(await screen.findByText('No brands found.')).toBeInTheDocument()
    })

    it('filters the grid by partner name via search', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra', code: '1111' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto', code: '2222' }),
        ]

        const { testUser } = await loginAndGoToBrands()

        await screen.findByText('Nova Safra')
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()

        await testUser.type(screen.getByPlaceholderText('Search brand or partner...'), 'Green Fields')

        await waitFor(() => expect(screen.queryByText('Nova Safra')).not.toBeInTheDocument())
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()
    })

    it('narrows the grid via the partner filter dropdown', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra', code: '1111' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto', code: '2222' }),
        ]

        const { container } = await loginAndGoToBrands()

        await screen.findByText('Nova Safra')

        // Only the grid's own filter dropdown exists at this point (the
        // create/edit dialog isn't open), so a plain `select` lookup is
        // unambiguous — see the note in the create/update/delete test below
        // for why the dialog's own picker later needs a different lookup
        // once the dialog is open and a second `<select>` exists.
        const filterSelect = container.querySelector('select') as HTMLSelectElement
        fireEvent.change(filterSelect, { target: { value: 'partner-2' } })

        await waitFor(() => expect(screen.queryByText('Nova Safra')).not.toBeInTheDocument())
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()
    })

    it('runs a full create -> update -> delete cycle on a brand, requiring a partner to be picked', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]

        const created = brand()
        createPartnerBrandMock.mockImplementation(async () => {
            serverBrands = [...serverBrands, created]
            return created
        })

        const { container, testUser } = await loginAndGoToBrands()

        await screen.findByText('No brands found.')

        // --- Create ---
        await testUser.click(screen.getByText('Add brand').closest('button') as HTMLButtonElement)

        // Every field in the dialog (including the partner picker) is
        // wrapped in a `Skeleton` that only renders its children once
        // onSuggestCode() resolves — querying for `<select>` elements before
        // that settles would only find the grid's own filter dropdown.
        // Waiting on the name input (also skeleton-gated) first guarantees
        // the dialog's picker is mounted too.
        const nameInput = await screen.findByPlaceholderText('Brand name')

        // The dialog's own partner picker is a second `<select>` layered on
        // top of the grid's still-mounted filter dropdown — both would
        // otherwise resolve to the same accessible name ("Partner"), so grab
        // the last `<select>` in DOM order (the one the dialog just added)
        // rather than querying by role/name.
        const selects = container.querySelectorAll('select')
        const dialogPartnerSelect = selects[selects.length - 1] as HTMLSelectElement

        // Submit is disabled until a partner is picked, even with every other
        // field filled in — this is the whole point of the picker.
        fireEvent.change(dialogPartnerSelect, { target: { value: 'partner-1' } })

        await testUser.type(nameInput, created.name)

        const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement
        const logoFile = new File(['logo-bytes'], 'logo.png', { type: 'image/png' })
        fireEvent.change(fileInput, { target: { files: [logoFile] } })

        const codeInput = screen.getByPlaceholderText('0000')
        fireEvent.change(codeInput, { target: { value: created.code } })

        await testUser.click(screen.getByRole('button', { name: 'Add' }))

        expect(await screen.findByText(created.name)).toBeInTheDocument()
        await waitFor(() =>
            expect(createPartnerBrandMock).toHaveBeenCalledWith(
                'partner-1',
                expect.objectContaining({ name: created.name, code: created.code, logo: logoFile }),
            ),
        )

        // --- Update ---
        const updated = { ...created, name: 'Nova Safra Renamed' }
        updatePartnerBrandMock.mockImplementation(async () => {
            serverBrands = serverBrands.map((b) => (b.id === created.id ? updated : b))
            return updated
        })

        await testUser.click(screen.getByRole('button', { name: 'Edit brand' }))

        const editNameInput = await screen.findByDisplayValue(created.name)
        await testUser.clear(editNameInput)
        await testUser.type(editNameInput, updated.name)
        await testUser.click(screen.getByRole('button', { name: 'Save' }))

        expect(await screen.findByText(updated.name)).toBeInTheDocument()
        await waitFor(() =>
            expect(updatePartnerBrandMock).toHaveBeenCalledWith(
                created.id,
                expect.objectContaining({ name: updated.name }),
            ),
        )

        // --- Delete ---
        deletePartnerBrandMock.mockImplementation(async () => {
            serverBrands = serverBrands.filter((b) => b.id !== created.id)
        })

        const trashButton = Array.from(container.querySelectorAll('button')).find(
            (btn) => !btn.getAttribute('aria-label') && btn.textContent?.trim() === '',
        ) as HTMLButtonElement
        expect(trashButton).toBeTruthy()

        await testUser.click(trashButton)
        expect(await screen.findByRole('button', { name: 'Confirm' })).toBeInTheDocument()
        await testUser.click(screen.getByRole('button', { name: 'Confirm' }))

        await waitFor(() => expect(deletePartnerBrandMock).toHaveBeenCalledWith(created.id))
        expect(await screen.findByText('No brands found.')).toBeInTheDocument()
    })
})
```

- [ ] **Step 2: Run it, iterate on real failures**

Run: `cd admin && npm test -- BrandsGrid`

Expected: all four tests pass. If a selector doesn't match (e.g. exact button text, or the heading's accessible name), inspect the real rendered output (`screen.debug()` or the error's printed DOM) and adjust the selector — don't change production code to make a selector convenient.

- [ ] **Step 3: Run the full admin test suite one more time**

Run: `cd admin && npm test`
Expected: everything passes — `BrandsGrid.test.tsx`, `PartnersGrid.test.tsx`, and the four other files touched in Task 4.

- [ ] **Step 4: Commit**

```bash
git add admin/src/features/partners/components/BrandsGrid.test.tsx
git commit -m "test(admin): cover BrandsGrid search, partner filter, and CRUD cycle"
```

---

## Final Verification

- [ ] Run `cd api && go build ./... && go vet ./... && go test ./...` — clean.
- [ ] Run `cd admin && npm run lint && npx tsc -b --noEmit && npm test` — clean.
- [ ] Manually smoke-test per the `run-sator` skill: start the stack, log in as staff, open `/brands`, create a brand picking a partner, confirm it appears filtered correctly, edit it, delete it, then go to `/partners`, click a partner's "Brands" icon, and confirm it lands on `/brands?partner=<id>` pre-filtered.
