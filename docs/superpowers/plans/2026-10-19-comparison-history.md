# Comparison History (5.20.0) Implementation Plan

**Goal:** A delivered comparison PDF becomes an entry in the existing history list, so a seller can resend it, reopen the comparison, pin it or remove it, exactly as with a delivered single calculation.

**Approved design (2026-10-18):** no separate comparison history. One list, one 30-entry cap, one 90-day expiry, one pin limit, one "Limpar histórico", sign-out clears it. Rows read "Marandu × Mombaça" with the PDF avatar, the client line and the time. Searchable by both cultivars, both standards, client and farm. "Com PDF" includes them automatically. Rows written before this change have no `kind` and read as calculations, so there is no migration.

**Calls made while planning (Google consistency):**
- Tapping a comparison row opens the comparison, the way tapping a calculation row restores it. "Abrir comparação" is therefore the row's primary action, not a menu item; the menu stays parallel to a calculation row's: Reenviar PDF, Enviar resumo, Fixar/Desafixar, Remover.
- Every delivery of a comparison creates a new frozen entry, as a calculation delivered twice does (each is a fact about what a client received). A history reshare writes nothing.

**Constraints:** `app/` only, plus the admin copy of the privacy policy. Everything in `CLAUDE.md` applies. Product text Portuguese with every key in `{pt,en,es}.ts`. Comments one line, two max, why not how. Lazy imports by path. No test reaches the network. Work stays on `development`; one work commit plus `./bump-version.sh minor`.

---

## Task 1: Entry type

`app/src/features/history/types.ts`: split `HistoryEntry` into a union.

```ts
interface HistoryEntryBase {
  id: string
  sessionBrandId: string
  at: number
  frozenAt?: number
  clientName?: string
  farmName?: string
  pinned?: boolean
}

// Rows written before comparisons were recorded carry no kind.
export interface CalculationHistoryEntry extends HistoryEntryBase {
  kind?: 'calculation'
  cultivarName: string
  standardName: string
  form: FormState
  result: Result
  areaHa?: string
}

// Only ever written on delivery, so it is always frozen.
export interface ComparisonHistoryEntry extends HistoryEntryBase {
  kind: 'comparison'
  frozenAt: number
  entries: [ComparisonEntry, ComparisonEntry]
}

export type HistoryEntry = CalculationHistoryEntry | ComparisonHistoryEntry
export const isComparisonHistory = (entry: HistoryEntry): entry is ComparisonHistoryEntry => entry.kind === 'comparison'
```

Fix every compile error this raises by narrowing, never by casting:
- `utils/historySession.ts`: `planHistoryWrite` and `isOpen` consider calculation entries only.
- `hooks/useHistorySession.ts`: `record`, `patchArea` and `freeze` look up calculation entries only.
- `utils/recentCultivars.ts`: a comparison contributes both cultivar names, A first.
- `SPVCalculator.tsx` and anything else reading `entry.form`/`cultivarName` off a `HistoryEntry`.

## Task 2: Storage read

`storage/historyStorage.ts` `listHistory`: normalise forms per kind (`normalizeForm` on each comparison entry's form too). A comparison row whose `entries` is not an array of exactly two objects, each with an object `form` and `result`, is unreadable: leave it out of the result and delete it in the same readwrite transaction, as pruned rows are. Tests in `historyStorage.test.ts`: a comparison row round-trips with its forms normalised; a malformed one is dropped and deleted; comparison rows count toward `HISTORY_MAX` and are exempt when pinned; a row without `kind` still reads as a calculation.

## Task 3: Row text

`utils/historyRow.ts`, all branching on `isComparisonHistory`:
- `historyHeadline`: for a comparison, `comparisonLabels(entries, t, language)` mapped to `label.chip ? label.full : label.short`, joined with `' × '`. This yields "Marandu × Mombaça", "Marandu Golden × Marandu Platinum", or "Marandu Golden × Marandu Golden" for an identical pair. The function now needs `language`; pass the `TextContext`.
- `historyResultLine`: for a comparison, `t('history.comparisonLine')` ("Comparação"); when both labels carry a `detail`, append `' · ' + detailA + ' × ' + detailB` so identical names are still told apart.
- `historyClientLine`: unchanged (base fields).
- `historyRowLabel`: unchanged in shape, uses the above.
- `matchesHistoryQuery`: for a comparison, both cultivar names, both standard labels (`'other'` reads as `calculator.standardOther`, as for calculations), client, farm.

Tests in `historyRow.test.ts` for each case above, including the identical-pair detail line and search by the second cultivar.

## Task 4: Recording a delivery

- `features/history/utils/comparisonHistory.ts` (new): pure `buildComparisonHistoryEntry(brandId, entries, client, now, id)` returning a `ComparisonHistoryEntry` with `at = frozenAt = now`, trimmed client and farm (empty becomes absent, as `freeze` does). Unit-tested.
- `ComparisonPdfDialog.tsx`: add `onPdfDelivered?: (client: ClientData) => void`, called after a successful share or download with the names the report carried, never on a reshare and never on a cancelled share sheet. Mirror `GeneratePDFDialog`.
- `ComparisonPage.tsx`: pass `onPdfDelivered` that builds the entry from the two current entries and `putHistory`s it; a failure only `console.warn`s (`[history] could not save the comparison`), never a toast, as calculation history does. Needs `brand` from `useAuth`; skip when there is no brand.

## Task 5: Reshare from history

- `ComparisonPdfDialog.tsx`: add `reshare?: { clientData: ClientData; onDone: () => void }`, the same contract as `GeneratePdfDialog`: no trigger button, the stored names are used, generation starts once the BRS lookup settles (`useEffectEvent` + a started ref), the "Preparando o PDF" snackbar is dismissed once generation ends, and `onDone` fires on every end (delivered, cancelled preview, failed generation). The BRS flag is frozen at start from the stored entries' cultivar names against the live list, as `openDialog` does. `rememberTypedClient` does nothing on a reshare.
- `HistorySheet.tsx`: `resharing` holds either kind; a comparison renders `ComparisonPdfDialog` lazily **by path**, inside the same `Suspense`.
- Tests in `ComparisonPdfDialog.test.tsx`: a reshare generates without opening the form, calls `onDone` after delivery and never calls `onPdfDelivered`; a normal delivery calls `onPdfDelivered` once with the typed names; a cancelled share calls neither.

## Task 6: Opening a comparison from history

- `features/calculator/types/comparisonLoad.ts` (new) plus, in `utils/calculatorLoad.ts`, `openInComparison(navigate, entries)` that navigates to `/comparison` with `{ state: { comparisonLoad: { entries } }, replace: true }` (replacing `/?history`, so back from the comparison returns to the calculator and does not reopen the sheet), and `readComparisonLoad(state)` that trusts nothing: exactly two objects with a string `id`, object `form` and object `result`, forms through `normalizeForm`.
- `useComparisons.ts`: add `replaceComparisons(entries)`.
- `ComparisonPage.tsx`: consume the load once, exactly as `SPVCalculator` does (`consumedLoadKey` ref on `location.key`, then `navigate(location.pathname, { replace: true, state: null })`). If the slots already held something other than these two ids, show `showUndoToast` with `comparison.openedToast` ("Comparação aberta") and Desfazer, which puts the previous slots back. Empty slots, or the same pair, get no toast.
- `HistorySheet.tsx`: a comparison row's `onOpen` calls `openInComparison`. Its menu: Reenviar PDF, Enviar resumo (`buildComparisonShareText` with `computeComparisonMetrics` and `comparisonLabelsById`, built inside the click for `navigator.share`), Fixar/Desafixar, Remover. Leading element: the PDF avatar.
- Tests: `calculatorLoad` reader rejects malformed shapes; `ComparisonPage.test.tsx` loads from router state, shows undo only when replacing other slots, and the undo restores them; `HistorySheet.test.tsx` renders a comparison row with its headline and client line, opens the comparison on tap, offers the four actions, finds it by the second cultivar's name and under "Com PDF".

## Task 7: Copy

`app/src/i18n/translations/{pt,en,es}.ts`:
- `history.comparisonLine`: "Comparação" / "Comparison" / "Comparación".
- `comparison.openedToast`: "Comparação aberta" / "Comparison opened" / "Comparación abierta".

## Task 8: Privacy policy

**Done as below, 2026-10-19.** The Batch B and C text was drafted at the same time, but 5.20 went to main first, so that draft waits in `2026-10-19-legal-batch-bc/`.

Section 3.1, all three languages, in **both** `app/` and `admin/` (`src/features/legal/assets/PRIVACY_POLICY.*.md`, kept byte-identical): "quando o relatório de um único cálculo é compartilhado ou baixado" becomes "quando o relatório de um cálculo ou de uma comparação é compartilhado ou baixado" (en: "the report of a calculation or a comparison"; es: "el informe de un cálculo o de una comparación"). The section 7 table row and paragraph say "Histórico de cálculos"; make them "Histórico de cálculos e comparações" (and the en/es equivalents) where they name the store. Bump `LEGAL_VERSION` to `"2026-10-19"` in both apps' `features/legal/version.ts`, and the policy's own "última atualização" date if it carries one. Nothing in production has accepted `2026-10-18` yet (production is 5.13.3), so sellers are prompted once either way.

## Task 9: Docs

- `app/README.md` "Calculation history": comparisons are recorded on delivery, the union type, the reshare and the open path.
- `docs/STATUS.md` batch-4 section: a short paragraph for 5.20.0.
- `docs/HANDOFF.md`: where it describes the history database and router-state loads, add the comparison load.

## Verification

In `app/`: `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`, `npm run lint`, `npm run check:tokens`, `npm run build` (then confirm `ComparisonPdfDialog` and `HistorySheet` are still separate chunks in `dist/assets/`), and `source ~/.local/share/nvm/nvm.sh; nvm exec 22 npx vitest run`. In `admin/`: `npm run build` and the legal tests. Chromium (phone width 360px and desktop): deliver a comparison PDF, open history, see the row; reopen it over a filled comparison and undo; resend it; search by the second cultivar; back from the comparison lands on the calculator.

## Delivery

One commit `feat(app): record delivered comparison PDFs in the history`, then `./bump-version.sh minor` and `chore: bump to 5.20.0`. Not pushed.
