# Comment Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace AI-artifact comments across `api/`, `app/`, and `admin/` with comments that explain *why* and *what*, reserving *how* for genuinely intricate code.

**Architecture:** Pure comment edit — no behavior change, no signature change, no test change. Work proceeds one directory at a time so each task is independently reviewable and the diff stays readable. Verification is the standard per-component CI commands: if any test, typecheck, or build result changes, something other than a comment was edited and must be reverted.

**Tech Stack:** No new dependencies. Go (`gofmt`, `go vet`, `go test`), TypeScript/vitest/eslint in both frontends.

## Global Constraints

- **No code changes whatsoever.** Only comment lines and doc comments. If a comment is wrong because the code is wrong, leave the code alone and note it in the task's commit body — do not fix it here.
- Do not touch generated code: `api/internal/db/sqlc/` is off-limits entirely.
- Do not delete a comment that carries information not recoverable from the code: a constraint, a rationale, a workaround for a specific platform/browser bug, a "why not the obvious thing" note, a link, or a cross-file coupling warning. These are the *why* comments this cleanup is meant to keep.
- Do delete: comments that restate the line below them in prose, section-divider banners that only name the obvious (`// COMMIT TRANSACTION` above `tx.Commit`), and multi-sentence preambles that explain the language/library rather than this codebase's decision.
- Go doc comments (`// FunctionName does X`) on exported identifiers stay — they're API documentation, not narration. Trim them to what a caller needs; don't delete them.
- Keep the existing voice and formatting of the comments that survive. Do not reflow or re-wrap untouched comment blocks — that inflates the diff for no gain.
- Verification per component (mirrors CI): `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`; `cd app` (or `admin`) `&& npm test && npx tsc -b --noEmit && npm run lint`.
- Never commit unless the plan step says to, and never push.

---

## File Structure

No files created or deleted. Modified, by task:

- Task 1: `api/internal/**/*.go` (excluding `internal/db/sqlc/`)
- Task 2: `app/src/**/*.{ts,tsx}`
- Task 3: `admin/src/**/*.{ts,tsx}`

Task order is by comment density (highest first, per the survey: `api/internal` ~547 comment lines, `app/src` ~590, `admin/src` ~216) but the tasks are independent — any order works, and a reviewer can reject one without affecting the others.

---

### Task 1: Clean up comments in `api/`

**Files:**
- Modify: `api/internal/**/*.go`, excluding `api/internal/db/sqlc/**`

**Interfaces:**
- Consumes: nothing.
- Produces: nothing. No symbol, signature, or type changes — later tasks are unaffected by this one.

- [ ] **Step 1: Establish the baseline**

Run:
```bash
cd api && gofmt -l . && go vet ./... && go test ./... && go build ./...
```
Expected: `gofmt -l .` prints nothing; vet, tests, and build all pass. Record the test count from the `go test` output — the final verification must match it exactly.

- [ ] **Step 2: Find the highest-density files**

Run:
```bash
cd api && grep -rc '^\s*//' internal --include='*.go' | grep -v '/sqlc/' | grep -v ':0$' | sort -t: -k2 -rn | head -20
```
Expected: a ranked list of files by comment-line count. These are the files to work through; the survey flagged `internal/partner_brands/`, `internal/standard/`, `internal/auth/ratelimit.go`, `internal/image/dto.go`, and `internal/server/routes.go` as the densest.

- [ ] **Step 3: Edit comments, one file at a time**

For each file from Step 2, apply the Global Constraints' keep/delete rules. Concrete examples of what each rule looks like in this codebase:

*Delete — restates the code:*
```go
	// COMMIT TRANSACTION
	if err := tx.Commit(ctx); err != nil {
```
becomes just the `if` statement. `tx.Commit` already says "commit transaction".

*Keep — records a decision the code cannot show:*
```go
// resolveBrsBrand decides whose logos watermark a BRS (EMBRAPA-restricted)
// cultivar report. The session's own brand wins when it is licensed to sell
// BRS; otherwise the single designated default carries the report. Returning
// an error rather than the session brand is deliberate — an unlicensed
// watermark on a BRS report is the exact failure this feature exists to
// prevent.
```
The last sentence is exactly the *why* worth keeping. The doc-comment form is also correct for an unexported-but-central function.

*Trim — a doc comment padded past what a caller needs:* keep the first sentence plus any constraint or error-behavior note; drop restated implementation steps.

Work in small batches (3-5 files) so a mistake is easy to isolate.

- [ ] **Step 4: Verify nothing but comments changed**

Run:
```bash
cd api && git diff -U0 -- . ':!internal/db/sqlc' | grep -E '^[+-]' | grep -vE '^[+-]{3}' | grep -vE '^[+-]\s*(//|$)'
```
Expected: **no output.** Any line printed here is a non-comment change that must be reverted before continuing.

- [ ] **Step 5: Run the full verification**

Run:
```bash
cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...
```
Expected: `gofmt -l .` prints nothing; vet, build pass; test count identical to the Step 1 baseline.

- [ ] **Step 6: Commit**

```bash
git add api/
git commit -m "docs(api): replace narration comments with rationale comments"
```

---

### Task 2: Clean up comments in `app/`

**Files:**
- Modify: `app/src/**/*.{ts,tsx}`

**Interfaces:**
- Consumes: nothing.
- Produces: nothing. No symbol, signature, or type changes.

- [ ] **Step 1: Establish the baseline**

Run:
```bash
cd app && npm test && npx tsc -b --noEmit && npm run lint
```
Expected: all pass. Record the test count (currently 49 tests across 11 files) — the final verification must match.

- [ ] **Step 2: Find the highest-density files**

Run:
```bash
cd app && grep -rc '^\s*//' src --include='*.ts' --include='*.tsx' | grep -v '\.test\.' | grep -v ':0$' | sort -t: -k2 -rn | head -20
```
Expected: a ranked list. The survey flagged `src/lib/pdf/`, `src/features/brs/`, `src/features/standards/`, and `src/features/calculator/components/GeneratePDFDialog.tsx` as densest.

- [ ] **Step 3: Edit comments, one file at a time**

Apply the same keep/delete rules. Concrete examples from this codebase:

*Delete — a banner restating the next line:*
```ts
  // BOOTSTRAP STANDARDS FROM CACHE
  const loadStandardsFromCache = useCallback(async () => {
```
The function name already says it.

*Keep — a platform-specific reason that is invisible in the code:*
```ts
// Android aggressively discards backgrounded tabs/PWAs to reclaim memory,
// which reloads the page and wipes plain useState — sessionStorage survives
// that reload (and is restored on tab-restore) while still clearing once the
// tab is actually closed.
```
Nothing in `sessionStorage.setItem` explains why it isn't `useState`.

*Keep — a cross-file coupling warning:*
```ts
// Called here, and only here: useStandards() runs its own IndexedDB
// bootstrap effect and SSE listener on every call site, so mounting it a
// second time would duplicate network fetches and IndexedDB write cycles.
```
This is a constraint a future editor would otherwise violate.

- [ ] **Step 4: Verify nothing but comments changed**

Run:
```bash
cd app && git diff -U0 -- src | grep -E '^[+-]' | grep -vE '^[+-]{3}' | grep -vE '^[+-]\s*(//|\*|/\*|\*/|$)'
```
Expected: **no output.** Anything printed is a non-comment change to revert.

- [ ] **Step 5: Run the full verification**

Run:
```bash
cd app && npm test && npx tsc -b --noEmit && npm run lint && npm run build
```
Expected: all pass; test count identical to the Step 1 baseline.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "docs(app): replace narration comments with rationale comments"
```

---

### Task 3: Clean up comments in `admin/`

**Files:**
- Modify: `admin/src/**/*.{ts,tsx}`

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: Establish the baseline**

Run:
```bash
cd admin && npm test && npx tsc -b --noEmit && npm run lint
```
Expected: all pass. Record the test count (currently 48 tests across 13 files).

- [ ] **Step 2: Find the highest-density files**

Run:
```bash
cd admin && grep -rc '^\s*//' src --include='*.ts' --include='*.tsx' | grep -v '\.test\.' | grep -v ':0$' | sort -t: -k2 -rn | head -20
```
Expected: a ranked list. `admin/src` is the sparsest of the three trees (~216 comment lines), so this task is the smallest.

- [ ] **Step 3: Edit comments, one file at a time**

Apply the same keep/delete rules as Tasks 1 and 2. `admin/`'s densest comments cluster in `src/features/standards/` and `src/features/partners/` — in particular, keep anything explaining a DB constraint the UI mirrors, e.g. the note on `handleCanSellBrsChange` in `PartnerBrandFormDialog.tsx` about unchecking default-status client-side to match the `default_brs_brand_must_sell_brs` check constraint. That coupling is invisible from the component alone.

- [ ] **Step 4: Verify nothing but comments changed**

Run:
```bash
cd admin && git diff -U0 -- src | grep -E '^[+-]' | grep -vE '^[+-]{3}' | grep -vE '^[+-]\s*(//|\*|/\*|\*/|$)'
```
Expected: **no output.**

- [ ] **Step 5: Run the full verification**

Run:
```bash
cd admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build
```
Expected: all pass; test count identical to the Step 1 baseline.

- [ ] **Step 6: Commit**

```bash
git add admin/src
git commit -m "docs(admin): replace narration comments with rationale comments"
```
