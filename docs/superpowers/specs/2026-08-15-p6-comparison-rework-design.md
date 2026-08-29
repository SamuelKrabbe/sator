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
   with no agronomic training, with the verdict leading and the input data
   folded away.
5. Argue from the true numbers: no rounding before a value reaches the screen,
   and a comparison that holds for broadcast, inline, and one of each.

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
| VC (cultural value) | Derived: `form.purityPoint × form.germination ÷ 100`, both already captured as percentages. `form.viability` is a third, separate field and is not part of VC — it already acts on PVS inside `calculateResults` |
| Report output | On-screen only |
| Dashboard shape | Stacked indicator rows, winner marked with a direction arrow **and** the improvement percentage; a real table from `md` up |
| Formula home | `app/`, client-side |
| Precision | Full precision end to end; rounding happens at render, never in stored state |
| Plantation methods | Both, on the m² basis; linear-metre rows appear when both entries are inline |
| Area projection | In scope: an optional hectare field turns the deltas into absolute money and plants |
| Break-even price | In scope: the price per kg at which the losing side would tie on cost per 1 000 plants |
| Hero order | Cost per 1 000 plants, then plants/ha, then PVS/m² |
| Loser styling | Unstyled. Winner tinted, arrowed, labelled "melhor"; never red on the other side |

## Architecture

Two new pure-function modules under `app/src/features/calculator/utils/`,
mirroring the existing `spvCalculations.ts` convention — no React, own tests —
and five presentation components under `components/`, none of which computes
anything:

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
  basis: 'm2' | 'm2+linear'
}

export function computeComparisonMetrics(
  a: ComparisonEntry,
  b: ComparisonEntry,
): ComparisonMetrics
```

Eight indicators, in the brief's order: cost per hectare, PVS/m², established
plants/m², plants/ha, cost per 1 000 established plants, investment efficiency
index, PVS advantage, established-plant advantage. Plus two more — PVS per
linear metre and established plants per linear metre — appended only when both
entries are `inline`, per the basis rule below. `ComparisonMetrics` carries
`basis: 'm2' | 'm2+linear'` so the dashboard can render its one-line note
without re-reading the forms.

Derivations, all from the brief:

- `plantsPerHectare = establishedPlantsPerM2 × 10 000`
- `costPerThousandPlants = investmentPerHectare ÷ (plantsPerHectare ÷ 1 000)`
- `efficiencyIndex = plantsPerHectare ÷ investmentPerHectare`
- `advantage = ((winner − loser) ÷ loser) × 100`

**Full precision, everywhere, rounded only at render.** Today
`calculateResults` returns `Math.round(...).toString()` for the four seed and
plant counts (`utils/spvCalculations.ts`), so a percentage derived from a
displayed 40 and 25 is not the true one. Rather than have the comparison
silently use different numbers than the calculator that produced them, the
rounding moves out of the calculation and into the views:

- `spvCalculations.ts` gains `computeRawResults(form, pms): RawResult`, a pure
  numeric version of the existing body. `calculateResults` becomes
  `computeRawResults` plus `String(...)` — same shape, same `Result` fields, no
  `Math.round`. `investmentPerHectare` keeps its 2-decimal fix, because it is
  money and the price input already is.
- Every consumer that today prints a `Result` field raw must format it:
  `SPVResult.tsx:116,121` and `ComparisonCard.tsx`'s `CardRow` calls. The right
  helper is `toDisplayFormat(value, locale, 0, 1)` — **not** `formatValue`,
  whose signature is `(value, locale, suffix)` and which takes no decimal
  arguments, falling back to `toLocaleFormat`'s 0–3 (`utils/formatting.ts`).
  `AreaResult` already works off `parseNumber` of the raw string and is
  unaffected.
- `computeComparisonMetrics` calls
  `computeRawResults(entry.form, parseNumber(entry.result.pms))`, so the metric
  numbers and the numbers on the cards come from one function. The comparison
  never re-implements a formula. `getPMS` is not reachable here — it needs the
  standards list, which the snapshot does not carry — which is exactly why
  `result.pms` exists on the entry.
- The existing `throw new Error('PMS inválido')` stays in `calculateResults`,
  where a user is standing in front of the form. `computeRawResults` does not
  throw; it is given a pms and computes. `computeComparisonMetrics` checks the
  pms itself and marks every indicator unusable rather than throwing inside a
  render — a corrupt snapshot must not blank the page.

One decimal is the display rule for per-m² and per-linear-metre counts, integer
for plants/ha, currency formatting for money, one decimal for percentages.
Nothing is persisted in IndexedDB — `Result` lives only in component state and
in the `sessionStorage` comparison snapshot — so there is no cache to migrate.

**Both plantation methods, compared on the m² basis.** `pureAndViableSeedsPerM2`
and `establishedPlantsPerM2` do not use `plantationLineSpacing` at all (verified
in `calculateResults`): they are `perGram × weightPerHectare × 0.1` and that
times germination. A broadcast ("throw") calculation and an inline one are
therefore genuinely comparable on m², as are two inline calculations with
different row spacings, and every economic indicator derives from
`establishedPlantsPerM2 × 10 000`.

The linear-metre figures are basis-dependent, so they appear as two extra
indicators — PVS per linear metre, established plants per linear metre — only
when **both** entries are `inline`. When the two methods differ, those rows are
omitted and the dashboard states why in one line ("métodos diferentes; a
comparação usa a base por m²"). When both are inline with different spacings,
the rows render and each subject chip carries its spacing, since that is what
makes the two linear numbers differ.

**Guards.** A zero, negative or unparseable denominator produces
`winner: null` and `deltaPercent: null`, rendered as an em dash — never
`Infinity`, `NaN` or a division by zero. Equal values produce `winner: null`
rather than an arbitrary winner. `overallWinner` is the product that wins the
majority of the agronomic indicators, and is `null` on a tie.

### Selling surfaces: area scale and break-even price

Percentages do not close a sale; absolute money on the buyer's own farm does.
Two derived figures carry that, both in `comparisonMetrics.ts` beside the rest:

```ts
export interface AreaProjection {
  areaHa: number
  investmentDifference: number   // absolute, in the winner's favour
  plantsDifference: number
  cheaperSide: Winner            // which one costs less across the area
  morePlantsSide: Winner
}

export function projectOverArea(metrics: ComparisonMetrics, areaHa: number): AreaProjection | null

export function breakEvenPricePerKg(a: ComparisonEntry, b: ComparisonEntry): { side: Winner; price: number } | null
```

**Area projection.** One `NumericField` (`unit="ha"`, `onEnter="blur"`, exactly
as `SPVResult.tsx:135` uses it for its own area input) sits under the verdict.
Empty by default — the verdict must read correctly with no input. On a valid
positive number it adds one line: "Em 100 ha: R$ 27.000 a menos e 8.000.000
plantas a mais." Both figures are the per-hectare deltas already in
`indicators`, multiplied; no new formula, no third code path.

**Break-even price.** Answers the only objection a cheaper competitor has:

```
breakEven_b = costPerThousandPlants_a × (plantsPerHectare_b ÷ 1000) ÷ weightPerHectare_b
```

— the price per kg at which B's cost per 1 000 established plants would equal
A's. Rendered as one sentence under the cost indicator: "O concorrente teria de
custar R$ 4,10/kg para empatar." Computed for the losing side only, and
suppressed when `weightPerHectare` or `plantsPerHectare` is zero, when the
losing side is already cheaper per 1 000 plants (nothing to break even on), or
when the resulting price is negative.

Both figures are money, and `formatCurrency` prints `US$` for `en`/`es` on the
same unconverted number (`utils/formatting.ts`) — see Risks.

### `utils/comparisonReport.ts`

```ts
export function buildComparisonReport(
  metrics: ComparisonMetrics,
  a: ComparisonEntry,
  b: ComparisonEntry,
  t: (key: DictKey, params?: Record<string, string | number>) => string,
): string[]     // one paragraph per element
```

`t`'s type is `LanguageContext`'s own (`src/i18n/LanguageContext.ts:44`) — there
is no `TFunction` in this codebase, and every key must exist in the `Dict` union
or `DictKey` rejects it at compile time.

One i18n template per sentence with interpolated numbers — never a sentence
assembled from concatenated fragments, which does not survive translation into
Spanish or English. Sentences are selected by what the metrics actually show:
the "although the initial investment is higher" clause appears only when the
agronomic winner is also the more expensive product, and the report degrades to
the neutral form when `overallWinner` is `null`. The closing conclusion
paragraph — judge on value delivered, not purchase price — is fixed copy.

### The screen: verdict first, inputs last

The comparison is the product; the two calculations are its evidence. The page
therefore reads top to bottom as answer, then support, then raw data:

```
/comparison                                  (the existing tab, no new route)

┌─ A · Marandu — Revestida        ✕ ─┐   ← ComparisonSubjects: two compact
└─ B · Mombaça — Nua              ✕ ─┘     chips, one line each, ~44px tall

┌────────────────────────────────────┐
│ Marandu entrega mais por hectare   │   ← ComparisonVerdict: headline, then
│ ▼ 23% custo / 1.000 plantas        │     benefit-first deltas — money per
│ ▲ 66,7% plantas/ha  ▲ 60% SPV/m²   │     outcome, stand, then mechanism
│ Área: [ 100 ] ha                   │
│ Em 100 ha: R$ 27.000 a menos       │   ← area projection, empty by default
│ e 8.000.000 plantas a mais         │
└────────────────────────────────────┘

Indicadores                              ← ComparisonDashboard: all eight
  Custo / ha                               indicators, stacked pairs below md,
  ┌──────────────┬──────────────┐          one Table from md up
  │ R$ 1.250,00  │ R$ 980,00    │
  │              │ ▼ 23% melhor │
  └──────────────┴──────────────┘
  "O concorrente teria de custar R$ 4,10/kg para empatar."
  … seven more

Relatório                                ← ComparisonReport
  Marandu apresentou desempenho …

▸ Dados dos cálculos                     ← ComparisonDetails: Chakra
                                           Collapsible, CLOSED by default,
                                           holding the two existing
                                           ComparisonCards side by side

[ Limpar comparação ]
```

Rationale for the collapse rather than a dropdown: a select would make the two
calculations mutually exclusive, and the whole point of the screen is seeing
both at once. A disclosure keeps them simultaneous, keeps every input one tap
away, and costs no vertical space until asked for. `Collapsible` ships in the
pinned Chakra 3.36.1 (verified) and is the first use of it in `app/` — its
trigger is a real button, so the keyboard and screen-reader path comes free.

Components, all presentation-only and all fed from the metrics object:

- `ComparisonSubjects.tsx` — the two chips, each carrying the cultivar name,
  the standard name and the existing remove control. This is the only place
  the `A`/`B` letters are stated; every other surface refers to products by
  cultivar name, because "A" means nothing to a farmer.
- `ComparisonVerdict.tsx` — the headline sentence, the three lead deltas and
  the area field. **Hero order is cost per 1 000 established plants, then
  plants/ha, then PVS/m²** — a buyer thinks in stand and money, not in seeds
  per gram; PVS is the mechanism, not the benefit. Renders a neutral "os dois
  se equivalem" form when `overallWinner` is `null`.
- `ComparisonDashboard.tsx` — stacked indicator rows below `md` (label, then A
  and B side by side), one `Table` from `md` up with the brief's Indicator | A
  | B | Best columns.

  **The winner is marked; the loser is not.** Winner cell takes
  `successContainer`/`onSuccessContainer`, an arrow, the percentage and a
  visible "melhor" label; the other cell stays plain `surface` text. No red,
  ever — both entries can be Sator cultivars, and painting one as a failure
  attacks the catalogue. The redundant text label also keeps the signal alive
  under colour blindness and on a grayscale print.
- `ComparisonReport.tsx` — the paragraphs in a `surface` card.
- `ComparisonDetails.tsx` — the `Collapsible` wrapping today's two
  `ComparisonCard`s.

The arrow direction follows the indicator, not the number: on cost per 1 000
plants a lower value wins and shows ▼, on plants/m² a higher value wins and
shows ▲. `Indicator.higherIsBetter` carries that, so no component re-derives it.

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
- `utils/spvCalculations.ts` — `computeRawResults` extracted, `Math.round`
  dropped from `calculateResults` (see Precision above). This is the one file
  in the phase that changes an existing formula path, so its existing tests
  carry the burden of proving the numbers did not move beyond the rounding.
- `components/SPVResult.tsx` — the two count `MetricRow`s (lines 116 and 121)
  format through `toDisplayFormat(..., locale, 0, 1)` instead of printing the
  raw string. It also gains an `isComparisonFull` prop so the "Adicionar à
  comparação" button whose `onClick` is at line 171 can disable itself; the
  button is here, not in `SPVCalculator`, which only owns the handler.
- `components/ComparisonPage.tsx` — subjects, verdict, dashboard, report,
  details disclosure, then the existing Clear button. The `SimpleGrid columns={{ base: 1, md: 2, xl: 3 }}`
  moves inside `ComparisonDetails` and loses its `xl: 3`.
- `components/ComparisonCard.tsx` — its `CardRow` values format through
  `toDisplayFormat`; gains a Treatment row (the standard name) and a VC row
  (derived), per the brief's basic-information list.
- `lib/pdf/pdf.ts:359,360,364,368` — the four count cells move from
  `formatValue` to `toDisplayFormat(..., 0, 1)`; left alone they inherit the
  3-decimal default and the PDF grows digits the printed report never had. The
  `pms`, `weightPerHectare`, spacing and area cells keep `formatValue` — they
  print user input, which was never rounded.
- `i18n/translations/{pt,en,es}.ts` — indicator labels, the report templates,
  the limit message and the mixed-basis note, in all three.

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

- Fewer than two entries: verdict, dashboard and report do not render at all.
  One entry renders its subject chip, a hint to add a second, and the details
  disclosure — open by default in that state, since there is nothing above it
  competing for the space. Zero entries keeps today's `EmptyState`
  (`components/common/EmptyState.tsx`, props `{ icon, title, description?,
  action? }`) with its "calculate" action.
- Unusable indicator (zero denominator, missing field on a snapshot from an
  older build): that row renders an em dash and takes no winner. One bad
  indicator never blanks the others.
- `sessionStorage` unavailable or corrupt: unchanged from today — the reader
  returns `[]` and the page shows its empty state.

## Testing

- `spvCalculations.test.ts` (existing) — extended to pin that
  `computeRawResults` and `calculateResults` agree to the rounding, and that an
  input whose true PVS/m² is 40.4 now reports 40.4 rather than 40. Run red
  first: an assertion that passes against the current rounded code proves
  nothing.
- `comparisonMetrics.test.ts` — the brief's own worked examples as the primary
  vectors: 40 vs 25 PVS → 60.0%; 20 vs 12 plants → 66.7%; 200 000 vs 120 000
  plants/ha → 80 000 difference. Plus zero denominators, equal values, a
  broadcast-vs-inline pair (asserting `basis: 'm2'` and no linear rows), an
  inline pair with different spacings (asserting `basis: 'm2+linear'`, that the
  linear rows appear and that the m² rows are unaffected by spacing), and a
  snapshot missing a field.
- `comparisonMetrics.test.ts`, continued — `projectOverArea` scales both deltas
  linearly and returns `null` for zero, negative and `NaN` areas;
  `breakEvenPricePerKg` reproduces a hand-computed price, returns `null` when
  the losing side is already cheaper per 1 000 plants, and never returns a
  negative price.
- `comparisonReport.test.ts` — sentence selection per metric shape (clear
  winner, expensive winner, tie) and non-empty output in all three languages.
- `ComparisonPage.test.tsx` — the two-item cap, the rejection message, winner
  marking on the right side, and the one-entry hint.
- Browser gate in Chromium at 390 and 1440, light and dark: the stacked rows,
  the `md` table, the arrows, the report, the disclosure open and closed, and
  the calculator result screen with its newly formatted counts. `CLAUDE.md`'s
  rule applies — this is new paint, so jsdom green is not evidence. The PDF is
  checked once by generating one and reading the file, not by a viewport.

## Risks

- **The formulas live only in the browser.** Recorded above as a deliberate
  exception with its reason. If the rule is ever reversed, `comparisonMetrics.ts`
  is the single file that moves, and its test vectors port to Go unchanged.
- **Dropping the rounding touches the calculator, not just the comparison.**
  Every displayed count is now formatted at the view, and a missed call site
  prints a float with a dot separator in a Portuguese UI — visible, not silent.
  The three files are named above with line numbers, and `grep -rn` over the
  four `Result` count fields finds every call site (`SPVResult.tsx`,
  `ComparisonCard.tsx`, `lib/pdf/pdf.ts`, plus their tests, whose expected
  strings move too); the browser gate covers the calculator screen, not only
  `/comparison`.
- **Money in `en`/`es` is not converted.** `formatCurrency` prints the same
  number with a `US$` prefix outside Portuguese, so an area projection reading
  "US$ 27.000 a menos" asserts an exchange rate nobody applied. Known and
  accepted for this phase — it is pre-existing behaviour across the app, not
  something P6 introduces, and Portuguese is the selling language. Whoever
  takes on real currency support fixes it in `utils/formatting.ts`, one place.
- **The report is a sales argument.** It states advantages the numbers support
  and never invents a recommendation the metrics do not carry; the neutral form
  exists for exactly that reason.
