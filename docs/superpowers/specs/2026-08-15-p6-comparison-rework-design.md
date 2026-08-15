# P6 — Comparison rework

Date: 2026-08-15

## Background

`app/`'s `/comparison` tab today accumulates an unlimited number of finished
calculations and renders each as a `ComparisonCard` in a 1/2/3-column grid.
Entries are frozen snapshots — `{ id, addedAt, cultivarName, standardName,
form, result }` — held by `useComparisons()` in `sessionStorage` under
`spv-calculator-comparisons`. The page shows values; it draws no conclusion.

The brief for this phase is `docs/superpowers/comparison-system-refactor.md`,
restored in `cb9626d` after being dropped as a superseded draft in `ffafa46`.
It is not a "limit to two" tweak: it specifies a two-product comparison, five
derived agronomic and economic metrics, best-value highlighting, and a
generated narrative report that argues value delivered over purchase price.
It is a sales argument engine.

This is P6, the last phase of the navigation and design-system program
(`specs/2026-08-02-navigation-and-design-system-design.md`), and it runs after
P5 so every surface it touches already reads the token vocabulary.

## Goals

1. Cap the comparison at two products, A and B.
2. Derive the brief's five metrics client-side and show which product wins each,
   with the size of the advantage.
3. Generate a technical report in the active language from those metrics.
4. Keep the whole thing on one existing tab, mobile-first, readable by someone
   with no agronomic training.

## Non-goals

- No new route and no new navigation destination. `/comparison`, `/` and
  `/cultivars` stay the three destinations.
- No API change, no endpoint, no version bump. Decided 2026-08-15: the formulas
  live in the browser with the rest of the comparison state, which keeps the
  feature working offline in the PWA. This is a deliberate, recorded exception
  to `CLAUDE.md`'s "`api/` is the source of truth for business rules" — the
  inputs are already client-side snapshots and a round trip would break the
  offline path for a screen a rep uses in a field.
- No comparison PDF and no share image. The report is on-screen only.
- No new calculator input. Treatment reads the entry's existing `standardName`;
  VC is derived from the fields already captured.

## Decisions taken during brainstorming

| Question | Decision |
|---|---|
| Third add | Blocked with the brief's message; the add control disables at two |
| Treatment | The standard name already on the snapshot |
| VC (cultural value) | Derived: `purity × germination ÷ 100` |
| Report output | On-screen only |
| Dashboard shape | Stacked indicator rows, winner marked with a direction arrow **and** the improvement percentage; a real table from `md` up |
| Formula home | `app/`, client-side |

## Architecture

Three new modules under `app/src/features/calculator/`, mirroring the existing
`utils/spvCalculations.ts` convention — pure functions, no React, own tests:

### `utils/comparisonMetrics.ts`

```ts
export type Winner = 'a' | 'b' | null

export interface Indicator {
  key: IndicatorKey       // 'costPerHectare' | 'pvsPerM2' | …
  a: number
  b: number
  winner: Winner          // null when equal, or when a value is unusable
  deltaPercent: number | null   // magnitude of the winner's advantage
  higherIsBetter: boolean
}

export interface ComparisonMetrics {
  indicators: Indicator[]
  plantsPerHectareDifference: number | null
  overallWinner: Winner
}

export function computeComparisonMetrics(
  a: ComparisonEntry,
  b: ComparisonEntry,
): ComparisonMetrics
```

Eight indicators, in the brief's order: cost per hectare, PVS/m², established
plants/m², plants/ha, cost per 1 000 established plants, investment efficiency
index, PVS advantage, established-plant advantage.

Derivations, all from the brief:

- `plantsPerHectare = establishedPlantsPerM2 × 10 000`
- `costPerThousandPlants = investmentPerHectare ÷ (plantsPerHectare ÷ 1 000)`
- `efficiencyIndex = plantsPerHectare ÷ investmentPerHectare`
- `advantage = ((winner − loser) ÷ loser) × 100`

**Inputs are recomputed, not read off `Result`'s strings.** `Result` stores
`Math.round(...).toString()`, so a percentage derived from the displayed 40 and
25 diverges visibly from the true one. `computeComparisonMetrics` re-derives the
unrounded per-m² figures from `entry.form` plus the stored `result.pms`, using
the same `parseNumber`/`parsePercentage` helpers `spvCalculations.ts` uses.

**Everything sits on the m² basis.** `spvCalculations` computes
`pureAndViableSeedsPerM2` and `establishedPlantsPerM2` for both plantation
methods, so a broadcast ("throw") calculation and an inline one stay
comparable. The per-linear-metre figures remain card-only, exactly as today.

**Guards.** A zero, negative or unparseable denominator produces
`winner: null` and `deltaPercent: null`, rendered as an em dash — never
`Infinity`, `NaN` or a division by zero. Equal values produce `winner: null`
rather than an arbitrary winner. `overallWinner` is the product that wins the
majority of the agronomic indicators, and is `null` on a tie.

### `utils/comparisonReport.ts`

```ts
export function buildComparisonReport(
  metrics: ComparisonMetrics,
  a: ComparisonEntry,
  b: ComparisonEntry,
  t: TFunction,
): string[]     // one paragraph per element
```

One i18n template per sentence with interpolated numbers — never a sentence
assembled from concatenated fragments, which does not survive translation into
Spanish or English. Sentences are selected by what the metrics actually show:
the "although the initial investment is higher" clause appears only when the
agronomic winner is also the more expensive product, and the report degrades to
the neutral form when `overallWinner` is `null`. The closing conclusion
paragraph — judge on value delivered, not purchase price — is fixed copy.

### `components/ComparisonDashboard.tsx` and `ComparisonReport.tsx`

Presentation only; both take the metrics object. `ComparisonDashboard` renders
stacked indicator rows below `md` (label, then A and B side by side, the winner
tinted with `successContainer`/`onSuccessContainer` and carrying an up or down
arrow plus the improvement percentage) and one `Table` from `md` up with the
brief's Indicator | A | B | Best columns. `ComparisonReport` renders the
paragraphs in a `surface` card.

### Changed existing modules

- `hooks/useComparisons.ts` — `addComparison` returns `false` when two entries
  are already held, and `readArrayFromStorage` truncates to two. Nothing is
  deployed, so a session holding three from an older build is simply cut, with
  no migration path.
- `hooks/useSpvCalculator.ts:144` — `addToComparison()` reads the rejection and
  raises `comparison.limitReached` as a toast instead of clearing the result,
  so a refused add does not cost the user the calculation they just ran. It
  also exposes `isComparisonFull`, which the calculator's "Adicionar à
  comparação" button uses to disable itself before the user gets that far.
- `components/ComparisonPage.tsx` — two-column grid at most, then the dashboard,
  then the report, then the existing Clear button.
- `components/ComparisonCard.tsx` — gains a Treatment row (the standard name)
  and a VC row (derived), per the brief's basic-information list.
- `i18n/translations/{pt,en,es}.ts` — indicator labels, the report templates and
  the limit message, in all three.

A/B order is add order: the older entry is A. There is no swap control.

## Data flow

```
useComparisons()  ──2 entries──▶  computeComparisonMetrics()  ──▶  ComparisonMetrics
                                                                    │
                        ┌───────────────────────────────────────────┤
                        ▼                                           ▼
              ComparisonDashboard                        buildComparisonReport()
                                                                    │
                                                                    ▼
                                                            ComparisonReport
```

`ComparisonPage` memoises the metrics on the two entry ids, so editing nothing
recomputes nothing; any add or remove recomputes both consumers at once, which
is the brief's "automatically update whenever one of the two products changes".

## Error handling

- Fewer than two entries: the dashboard and report do not render at all. One
  entry shows its card plus a hint to add a second; zero keeps today's
  `EmptyState`.
- Unusable indicator (zero denominator, missing field on a snapshot from an
  older build): that row renders an em dash and takes no winner. One bad
  indicator never blanks the others.
- `sessionStorage` unavailable or corrupt: unchanged from today — the reader
  returns `[]` and the page shows its empty state.

## Testing

- `comparisonMetrics.test.ts` — the brief's own worked examples as the primary
  vectors: 40 vs 25 PVS → 60.0%; 20 vs 12 plants → 66.7%; 200 000 vs 120 000
  plants/ha → 80 000 difference. Plus zero denominators, equal values, a
  broadcast-vs-inline pair, and a snapshot missing a field.
- `comparisonReport.test.ts` — sentence selection per metric shape (clear
  winner, expensive winner, tie) and non-empty output in all three languages.
- `ComparisonPage.test.tsx` — the two-item cap, the rejection message, winner
  marking on the right side, and the one-entry hint.
- Browser gate in Chromium at 390 and 1440, light and dark: the stacked rows,
  the `md` table, the arrows and the report. `CLAUDE.md`'s rule applies — this
  is new paint, so jsdom green is not evidence.

## Risks

- **The formulas live only in the browser.** Recorded above as a deliberate
  exception with its reason. If the rule is ever reversed, `comparisonMetrics.ts`
  is the single file that moves, and its test vectors port to Go unchanged.
- **The report is a sales argument.** It states advantages the numbers support
  and never invents a recommendation the metrics do not carry; the neutral form
  exists for exactly that reason.
