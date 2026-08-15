# P6 Comparison Rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `app/`'s `/comparison` tab from a list of calculation cards into a two-product sales argument — derived agronomic and economic indicators, a verdict, an area projection, a break-even price and a generated report.

**Architecture:** Two new pure-function modules (`utils/comparisonMetrics.ts`, `utils/comparisonReport.ts`) do every calculation; five new presentation components render them; the existing `ComparisonCard` moves inside a collapsed disclosure. Rounding is removed from `calculateResults` so the metrics and the cards argue from the same numbers, and every view formats at render.

**Tech Stack:** React 19, TypeScript, Chakra UI 3.36.1 (exact pin), vitest + Testing Library, `react-icons/md`, Vite.

**Spec:** `docs/superpowers/specs/2026-08-15-p6-comparison-rework-design.md` (read it; this plan argues from it)

## Global Constraints

- **Tokens.** Screens read `textStyle` (`pageTitle`/`sectionTitle`/`cardTitle`/`body`/`bodySm`/`label`/`metric`) and role radii (`control`/`surface`/`indicator`/`indicatorLarge`/`sheet`). Never `fontSize`, `<Heading size>`, a t-shirt radius or a raw px radius. Spacing comes from `1 · 2 · 3 · 4 · 6 · 8 · 12` or `gutter`/`stack`/`section`. Colours come from `theme/semantic.ts` roles, never raw scale steps.
- **Token guard.** `app/scripts/migrated-files.json` lists the files `npm run check:tokens` checks. Every new component file goes in that list **in the same commit that creates it**.
- **i18n.** Keys are exactly two levels: `section.prop` (`DictKey` in `src/i18n/LanguageContext.ts:12` builds `` `${S}.${keyof Dict[S]}` ``). There is **no nesting** — `comparison.indicators.cost` will not compile. Interpolation is `{{name}}` with **double braces** (`interpolate()`, same file, line 35). Every key must exist in `src/i18n/translations/pt.ts`, `en.ts` **and** `es.ts`; `pt` is the type source, so a key missing from `en`/`es` is a type error.
- **Comments.** Only *why*, never *what*, and only where non-obvious. No `TODO` left behind.
- **Tests.** Run every new test red before implementing and read the failure *reason* — a test that passes against nothing is a defect this project has shipped three times. No suite run at all after a comment-only edit; one full run before each commit.
- **jsdom green is not evidence.** Task 9 is a real-browser gate in Chromium via `~/.claude/skills/playwright-chromium/SKILL.md`. Do not claim the screen works before it.
- **Git.** Scope every `git add` to the exact paths the task changed. Never push, never merge to `main`, never touch `.env`.
- **No back-compat.** Sator has never deployed; delete and rename freely, no shims, no migrations.

---

### Task 1: Full precision — drop rounding from the calculation, format at the views

**Files:**
- Modify: `app/src/features/calculator/utils/spvCalculations.ts:41-79`
- Modify: `app/src/features/calculator/components/SPVResult.tsx:114-122`
- Modify: `app/src/features/calculator/components/ComparisonCard.tsx:40-50,68-70`
- Modify: `app/src/lib/pdf/pdf.ts:359,360,364,368`
- Test: `app/src/features/calculator/utils/spvCalculations.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `computeRawResults(form: FormState, pms: number): RawResult` where
  ```ts
  export interface RawResult {
    pureAndViableSeedsPerM2: number
    pureAndViableSeedsPerLinearM: number
    establishedPlantsPerM2: number
    establishedPlantsPerLinearM: number
    investmentPerHectare: number
    pms: number
  }
  ```
  Task 3 calls it. `Result` keeps its existing string field names and is unchanged in shape.

- [ ] **Step 1: Write the failing test**

Append to `app/src/features/calculator/utils/spvCalculations.test.ts`:

```ts
import { calculateResults, computeRawResults } from './spvCalculations';

// PMS 10 g, purity 100%, viability 100%, germination 100%, 10 kg/ha
// → 1000/10 × 1 = 100 pure seeds/g; × 10 × 0.1 = 100 PVS/m².
// Nudging purity to 40.4% makes the true PVS/m² 40.4 — the old
// Math.round reported 40 and threw the .4 away.
const fractionalForm = {
  cultivarStandard: 'other',
  customPMS: '10',
  plantationMethod: 'throw',
  plantationLineSpacing: '',
  purityPoint: '40,4',
  viability: '100',
  germination: '100',
  weightPerHectare: '10',
  pricePerKg: '30',
} as never;

describe('computeRawResults', () => {
  it('keeps the fractional part the old rounding discarded', () => {
    const raw = computeRawResults(fractionalForm, 10);
    expect(raw.pureAndViableSeedsPerM2).toBeCloseTo(40.4, 6);
    expect(raw.establishedPlantsPerM2).toBeCloseTo(40.4, 6);
  });

  it('agrees with calculateResults, which now stringifies without rounding', () => {
    const raw = computeRawResults(fractionalForm, 10);
    const result = calculateResults(fractionalForm, { id: 'c' } as never, [
      { id: 'other', name: 'Other', pms: {} },
    ] as never);
    expect(Number(result.pureAndViableSeedsPerM2)).toBeCloseTo(raw.pureAndViableSeedsPerM2, 6);
    // Binary floating point makes this '40.400000000000006', not '40.4' — the
    // point is that the .4 survives at all. The views format it to "40,4".
    expect(result.pureAndViableSeedsPerM2).not.toBe('40');
    expect(Number(result.pureAndViableSeedsPerM2)).toBeCloseTo(40.4, 6);
  });
});
```

- [ ] **Step 2: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/utils/spvCalculations.test.ts`
Expected: FAIL — `computeRawResults is not a function`. After Step 3's extraction but before the rounding is dropped, the second test would fail with `expected '40' to be '40.4'`; that is the assertion that proves the change, so confirm you see one of those two messages and not a pass.

- [ ] **Step 3: Extract the raw calculation and drop the rounding**

In `app/src/features/calculator/utils/spvCalculations.ts`, replace the body of `calculateResults` with a call to a new exported function. The arithmetic is moved verbatim — do not retype it:

```ts
export interface RawResult {
  pureAndViableSeedsPerM2: number
  pureAndViableSeedsPerLinearM: number
  establishedPlantsPerM2: number
  establishedPlantsPerLinearM: number
  investmentPerHectare: number
  pms: number
}

// Split out of calculateResults so the comparison derives its metrics from
// the same arithmetic instead of re-implementing it, and so no value is
// rounded before a view formats it. Callers supply the PMS: getPMS needs the
// standards list, which a stored comparison snapshot does not carry.
export function computeRawResults(form: FormState, pms: number): RawResult {
  const viability = parsePercentage(form.viability)
  const germination = parsePercentage(form.germination)
  const purityPoint = parsePercentage(form.purityPoint)
  const weightPerHectare = parseNumber(form.weightPerHectare)
  const plantationLineSpacing = parseNumber(form.plantationLineSpacing) / 100
  const pricePerKg = parseNumber(form.pricePerKg)

  const pureSeedsPerGram = (1000 / pms) * purityPoint
  const pureAndViableSeedsPerGram = pureSeedsPerGram * viability
  const pureAndViableSeedsPerM2 = pureAndViableSeedsPerGram * weightPerHectare * 0.1
  const establishedPlantsPerM2 = pureAndViableSeedsPerM2 * germination
  const pureAndViableSeedsPerLinearM =
    (pureAndViableSeedsPerGram * weightPerHectare * plantationLineSpacing) / 10
  const establishedPlantsPerLinearM = pureAndViableSeedsPerLinearM * germination
  const investmentPerHectare = pricePerKg * weightPerHectare

  return {
    pureAndViableSeedsPerM2,
    pureAndViableSeedsPerLinearM,
    establishedPlantsPerM2,
    establishedPlantsPerLinearM,
    investmentPerHectare,
    pms,
  }
}

export function calculateResults(
  form: FormState,
  cultivar: CultivarResponse,
  standards: StandardWithPms[]
): Result {
  const pms = getPMS(cultivar, form, standards)
  if (!pms) throw new Error('PMS inválido')

  const raw = computeRawResults(form, pms)

  return {
    pureAndViableSeedsPerM2: raw.pureAndViableSeedsPerM2.toString(),
    pureAndViableSeedsPerLinearM: raw.pureAndViableSeedsPerLinearM.toString(),
    establishedPlantsPerM2: raw.establishedPlantsPerM2.toString(),
    establishedPlantsPerLinearM: raw.establishedPlantsPerLinearM.toString(),
    // Money keeps its 2-decimal fix: the price input is already 2-decimal,
    // and a float artefact in a currency string is a bug report.
    investmentPerHectare: Number(raw.investmentPerHectare.toFixed(2)).toString(),
    pms: raw.pms.toString(),
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/utils/spvCalculations.test.ts`
Expected: PASS.

- [ ] **Step 5: Format the counts at every view that printed them raw**

`SPVResult.tsx` — add the import and format both count rows:

```tsx
import { formatCurrency, toDisplayFormat } from '@/utils/formatting'
```

```tsx
                    <MetricRow
                        label={t('calculator.pureSeedsPerUnit', { unit })}
                        value={toDisplayFormat(headlineValue, locale, 0, 1)}
                        emphasis
                    />
                    <MetricRow
                        label={t('calculator.establishedPlantsPerUnit', { unit })}
                        value={toDisplayFormat(
                            isThrow ? result.establishedPlantsPerM2 : result.establishedPlantsPerLinearM,
                            locale,
                            0,
                            1,
                        )}
                    />
```

`ComparisonCard.tsx` — the PMS and seed rows print raw strings today; route the count through the same helper (`locale` comes from `useLanguage()`, which the component already calls):

```tsx
                    <CardRow
                        label={t('calculator.pureSeedsPerUnit', { unit })}
                        value={toDisplayFormat(seedsPerUnit, locale, 0, 1)}
                    />
```

`lib/pdf/pdf.ts` — the four count cells at lines 359, 360, 364 and 368 move from `formatValue(x, locale)` to `toDisplayFormat(x, locale, 0, 1)`. Add `toDisplayFormat` to the existing import on line 5. **Do not touch** the `pms`, `weightPerHectare`, spacing or area cells: those print user input, which was never rounded.

`formatValue` is the wrong helper for this — its signature is `(value, locale, suffix)` and it takes no decimal arguments, falling back to `toLocaleFormat`'s 0–3 (`src/utils/formatting.ts`).

- [ ] **Step 6: Fix the fallout in existing tests**

Run: `cd app && npx vitest run`
Expected: failures only in `SPVCalculator.test.tsx`, `GeneratePDFDialog.test.tsx` and `ComparisonPage.test.tsx`, where an expected string like `'120'` now reads `'120,5'` or is formatted with a locale separator. Update those expectations to the formatted value. If a test fails for any other reason, stop and report it — that is a real regression, not a fixture drift.

- [ ] **Step 7: Verify the token guard and types**

Run: `cd app && npm run check:tokens && npx tsc --noEmit && npm run lint`
Expected: all three clean.

- [ ] **Step 8: Commit**

```bash
git add app/src/features/calculator/utils/spvCalculations.ts \
        app/src/features/calculator/utils/spvCalculations.test.ts \
        app/src/features/calculator/components/SPVResult.tsx \
        app/src/features/calculator/components/ComparisonCard.tsx \
        app/src/lib/pdf/pdf.ts \
        app/src/features/calculator/components/SPVCalculator.test.tsx \
        app/src/features/calculator/components/GeneratePDFDialog.test.tsx \
        app/src/features/calculator/components/ComparisonPage.test.tsx
git commit -m "refactor(app): compute results at full precision, round at the view

calculateResults rounded four counts to integers before storing them, so a
percentage derived from a displayed 40 and 25 was not the true one — and the
comparison is about to derive exactly those percentages. computeRawResults is
extracted from the existing body and calculateResults stringifies it without
Math.round; SPVResult, ComparisonCard and the PDF format with toDisplayFormat
at one decimal. Money keeps its 2-decimal fix."
```

---

### Task 2: Cap the comparison at two

**Files:**
- Modify: `app/src/features/calculator/hooks/useComparisons.ts:35,57-59`
- Modify: `app/src/features/calculator/hooks/useSpvCalculator.ts:144-160`
- Modify: `app/src/features/calculator/components/SPVCalculator.tsx:140-149`
- Modify: `app/src/features/calculator/components/SPVResult.tsx:60-67,165-175`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`
- Test: `app/src/features/calculator/hooks/useComparisons.test.ts` (create)

**Interfaces:**
- Consumes: nothing.
- Produces: `MAX_COMPARISONS = 2` (exported from `useComparisons.ts`); `addComparison(entry): boolean` (`false` = rejected); `useComparisons()` additionally returns `isComparisonFull: boolean`; `useSpvCalculator()`'s `addToComparison(): boolean` and `isComparisonFull: boolean`; `SPVResult` gains the prop `isComparisonFull: boolean`.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/calculator/hooks/useComparisons.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useComparisons, MAX_COMPARISONS } from './useComparisons'
import type { ComparisonEntry } from '@/features/calculator'

const entry = (id: string) => ({
  id,
  addedAt: 1,
  cultivarName: 'Marandu',
  standardName: 'Revestida',
  form: {},
  result: {},
}) as unknown as ComparisonEntry

beforeEach(() => sessionStorage.clear())

describe('useComparisons', () => {
  it('accepts two entries and rejects the third', () => {
    const { result } = renderHook(() => useComparisons())

    act(() => { expect(result.current.addComparison(entry('a'))).toBe(true) })
    act(() => { expect(result.current.addComparison(entry('b'))).toBe(true) })
    act(() => { expect(result.current.addComparison(entry('c'))).toBe(false) })

    expect(result.current.comparisons.map((e) => e.id)).toEqual(['a', 'b'])
    expect(result.current.isComparisonFull).toBe(true)
  })

  it('truncates a stored session that already holds more than two', () => {
    sessionStorage.setItem(
      'spv-calculator-comparisons',
      JSON.stringify([entry('a'), entry('b'), entry('c')]),
    )
    const { result } = renderHook(() => useComparisons())
    expect(result.current.comparisons).toHaveLength(MAX_COMPARISONS)
  })

  it('frees a slot on remove', () => {
    const { result } = renderHook(() => useComparisons())
    act(() => { result.current.addComparison(entry('a')) })
    act(() => { result.current.addComparison(entry('b')) })
    act(() => { result.current.removeComparison('a') })
    expect(result.current.isComparisonFull).toBe(false)
    act(() => { expect(result.current.addComparison(entry('c'))).toBe(true) })
  })
})
```

- [ ] **Step 2: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/hooks/useComparisons.test.ts`
Expected: FAIL — `MAX_COMPARISONS` is not exported, and `addComparison` returns `undefined`, not `true`.

- [ ] **Step 3: Implement the cap**

In `useComparisons.ts`:

```ts
// The comparison argues one product against one other. A third card has no
// place in a verdict, and the brief blocks it rather than dropping the oldest.
export const MAX_COMPARISONS = 2;
```

```ts
  const [comparisons, setComparisons] = useState<ComparisonEntry[]>(
    () => readArrayFromStorage<ComparisonEntry>(COMPARISONS_STORAGE_KEY).slice(0, MAX_COMPARISONS),
  );
```

```ts
  // Returns false when the comparison is already full, so the caller can
  // raise the limit message instead of reporting a success that never
  // happened. Reads `comparisons` rather than the setState callback because
  // the answer has to be available synchronously to the caller.
  const addComparison = (entry: ComparisonEntry): boolean => {
    if (comparisons.length >= MAX_COMPARISONS) return false;
    setComparisons((prev) => (prev.length >= MAX_COMPARISONS ? prev : [...prev, entry]));
    return true;
  };
```

and add to the returned object:

```ts
    isComparisonFull: comparisons.length >= MAX_COMPARISONS,
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/hooks/useComparisons.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Propagate the rejection to the calculator**

`useSpvCalculator.ts` — `addToComparison` must not clear the result when the add was refused:

```ts
  const addToComparison = (): boolean => {
    if (!result) return false;
    const standard = activeStandards.find((s) => s.id === form.cultivarStandard);
    const added = addComparison({
      id: crypto.randomUUID(),
      addedAt: Date.now(),
      cultivarName: form.cultivarName,
      standardName: standard?.name ?? '',
      form,
      result,
    });
    // A refused add must not cost the user the calculation they just ran.
    if (!added) return false;
    // Same effect as editing any field: the user must Calculate again before
    // adding, which stops an identical entry being added twice by accident.
    setResult(null);
    return true;
  };
```

and add `isComparisonFull` to the hook's return object, taken from `useComparisons()`.

`SPVCalculator.tsx` — the toast branches on the result instead of firing unconditionally:

```tsx
    const handleAddToComparison = () => {
        const added = addToComparison()
        toaster.create({
            title: added ? t('comparison.addedToast') : t('comparison.limitReached'),
            type: added ? 'success' : 'error',
            duration: added ? 2000 : 4000,
            closable: true,
        })
    }
```

Destructure `isComparisonFull` from `useSpvCalculator()` and pass it to `<SPVResult ... isComparisonFull={isComparisonFull} />`.

`SPVResult.tsx` — add `isComparisonFull: boolean` to `SPVResultDisplayProps`, destructure it, and disable the add button:

```tsx
                            <Button
                                width="100%"
                                size="sm"
                                variant="outline"
                                borderRadius="control"
                                disabled={isComparisonFull}
                                onClick={onAddToComparison}
                            >
                                {isComparisonFull ? t('comparison.limitReachedShort') : t('comparison.addButton')}
                            </Button>
```

- [ ] **Step 6: Add the three translations**

`pt.ts`, inside `comparison`:

```ts
    limitReached: 'Só é possível comparar dois cálculos ao mesmo tempo. Remova um antes de adicionar outro.',
    limitReachedShort: 'Comparação cheia',
```

`en.ts`:

```ts
    limitReached: 'Only two calculations can be compared at the same time. Remove one before adding another.',
    limitReachedShort: 'Comparison full',
```

`es.ts`:

```ts
    limitReached: 'Solo se pueden comparar dos cálculos a la vez. Elimina uno antes de agregar otro.',
    limitReachedShort: 'Comparación llena',
```

- [ ] **Step 7: Run the suite, types and lint**

Run: `cd app && npx vitest run && npx tsc --noEmit && npm run lint`
Expected: green. `SPVCalculator.test.tsx` may need `isComparisonFull` added to a mocked hook return — that is expected fixture work, not a regression.

- [ ] **Step 8: Commit**

```bash
git add app/src/features/calculator/hooks/useComparisons.ts \
        app/src/features/calculator/hooks/useComparisons.test.ts \
        app/src/features/calculator/hooks/useSpvCalculator.ts \
        app/src/features/calculator/components/SPVCalculator.tsx \
        app/src/features/calculator/components/SPVCalculator.test.tsx \
        app/src/features/calculator/components/SPVResult.tsx \
        app/src/i18n/translations/pt.ts \
        app/src/i18n/translations/en.ts \
        app/src/i18n/translations/es.ts
git commit -m "feat(app): cap the comparison at two calculations

A verdict needs exactly two products. addComparison now returns false when
full, useSpvCalculator stops clearing the result on a refused add, and the
toast branches on the outcome instead of always reporting success — the
unconditional toast was already on the open-debt list. The add button
disables at two, and a stored session holding three is truncated on read."
```

---

### Task 3: `comparisonMetrics.ts` — the indicators

**Files:**
- Create: `app/src/features/calculator/utils/comparisonMetrics.ts`
- Create: `app/src/features/calculator/utils/comparisonMetrics.test.ts`
- Modify: `app/src/features/calculator/utils/index.ts`

**Interfaces:**
- Consumes: `computeRawResults` (Task 1).
- Produces:
  ```ts
  export type Winner = 'a' | 'b' | null
  export type IndicatorKey =
    | 'costPerHectare' | 'pvsPerM2' | 'plantsPerM2' | 'plantsPerHectare'
    | 'costPerThousandPlants' | 'efficiencyIndex' | 'pvsAdvantage' | 'plantsAdvantage'
    | 'pvsPerLinearM' | 'plantsPerLinearM'
  export interface Indicator { key: IndicatorKey; a: number; b: number; winner: Winner; deltaPercent: number | null; higherIsBetter: boolean }
  export interface ComparisonMetrics { indicators: Indicator[]; plantsPerHectareDifference: number | null; overallWinner: Winner; basis: 'm2' | 'm2+linear' }
  export function computeComparisonMetrics(a: ComparisonEntry, b: ComparisonEntry): ComparisonMetrics
  ```
  Tasks 4, 5, 7 and 8 consume these names exactly.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/calculator/utils/comparisonMetrics.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { computeComparisonMetrics } from './comparisonMetrics'
import type { ComparisonEntry } from '@/features/calculator'

// PMS 10 g, purity 100%, viability 100%, germination 100% ⇒ PVS/m² equals
// weightPerHectare × 10. So 4 kg/ha → 40 PVS/m² and 2,5 kg/ha → 25, the
// brief's own worked example.
function entry(overrides: {
  id: string
  weightPerHectare: string
  pricePerKg: string
  germination?: string
  plantationMethod?: 'throw' | 'inline'
  plantationLineSpacing?: string
}): ComparisonEntry {
  return {
    id: overrides.id,
    addedAt: 1,
    cultivarName: overrides.id,
    standardName: 'Revestida',
    form: {
      cultivarName: overrides.id,
      cultivarStandard: 'other',
      customPMS: '10',
      plantationMethod: overrides.plantationMethod ?? 'throw',
      plantationLineSpacing: overrides.plantationLineSpacing ?? '',
      purityPoint: '100',
      viability: '100',
      germination: overrides.germination ?? '100',
      weightPerHectare: overrides.weightPerHectare,
      pricePerKg: overrides.pricePerKg,
    },
    result: { pms: '10' },
  } as unknown as ComparisonEntry
}

const find = (m: ReturnType<typeof computeComparisonMetrics>, key: string) =>
  m.indicators.find((i) => i.key === key)!

describe('computeComparisonMetrics', () => {
  it("reproduces the brief's PVS advantage: 40 vs 25 is 60%", () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '2,5', pricePerKg: '30' }),
    )
    const pvs = find(m, 'pvsPerM2')
    expect(pvs.a).toBeCloseTo(40, 6)
    expect(pvs.b).toBeCloseTo(25, 6)
    expect(pvs.winner).toBe('a')
    expect(pvs.deltaPercent).toBeCloseTo(60, 6)
    expect(pvs.higherIsBetter).toBe(true)
  })

  it("reproduces the brief's established-plant advantage: 20 vs 12 is 66.7%", () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30', germination: '50' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30', germination: '30' }),
    )
    const plants = find(m, 'plantsPerM2')
    expect(plants.a).toBeCloseTo(20, 6)
    expect(plants.b).toBeCloseTo(12, 6)
    expect(plants.deltaPercent).toBeCloseTo(66.6667, 3)
    expect(m.plantsPerHectareDifference).toBeCloseTo(80000, 6)
  })

  it('treats a lower cost per thousand plants as the winner', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '20' }),
    )
    const cost = find(m, 'costPerThousandPlants')
    expect(cost.higherIsBetter).toBe(false)
    expect(cost.winner).toBe('b')
    expect(m.overallWinner).toBe('b')
  })

  it('takes no winner and no percentage when a value is unusable', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '0', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' }),
    )
    const cost = find(m, 'costPerThousandPlants')
    expect(cost.winner).toBeNull()
    expect(cost.deltaPercent).toBeNull()
    expect(Number.isFinite(cost.a)).toBe(false)
  })

  it('takes no winner when the two are equal', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' }),
    )
    expect(find(m, 'pvsPerM2').winner).toBeNull()
    expect(m.overallWinner).toBeNull()
  })

  it('compares broadcast against inline on the m² basis and omits the linear rows', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30', plantationMethod: 'inline', plantationLineSpacing: '50' }),
    )
    expect(m.basis).toBe('m2')
    expect(m.indicators.some((i) => i.key === 'pvsPerLinearM')).toBe(false)
    expect(find(m, 'pvsPerM2').a).toBeCloseTo(find(m, 'pvsPerM2').b, 6)
  })

  it('adds the linear rows when both are inline, leaving the m² rows spacing-free', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30', plantationMethod: 'inline', plantationLineSpacing: '50' }),
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30', plantationMethod: 'inline', plantationLineSpacing: '25' }),
    )
    expect(m.basis).toBe('m2+linear')
    const linear = find(m, 'pvsPerLinearM')
    expect(linear.a).toBeCloseTo(20, 6)
    expect(linear.b).toBeCloseTo(10, 6)
    expect(find(m, 'pvsPerM2').winner).toBeNull()
  })

  it('survives a snapshot with a missing pms rather than throwing', () => {
    const broken = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    const m = computeComparisonMetrics(
      { ...broken, result: {} as never },
      entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' }),
    )
    expect(m.overallWinner).toBeNull()
    expect(m.indicators.every((i) => i.winner === null)).toBe(true)
  })
})
```

- [ ] **Step 2: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/utils/comparisonMetrics.test.ts`
Expected: FAIL — cannot resolve `./comparisonMetrics`.

- [ ] **Step 3: Implement the module**

Create `app/src/features/calculator/utils/comparisonMetrics.ts`:

```ts
import { parseNumber } from '@/utils/numbers'
import type { ComparisonEntry } from '@/features/calculator'
import { computeRawResults, type RawResult } from './spvCalculations'

export type Winner = 'a' | 'b' | null

export type IndicatorKey =
  | 'costPerHectare'
  | 'pvsPerM2'
  | 'plantsPerM2'
  | 'plantsPerHectare'
  | 'costPerThousandPlants'
  | 'efficiencyIndex'
  | 'pvsAdvantage'
  | 'plantsAdvantage'
  | 'pvsPerLinearM'
  | 'plantsPerLinearM'

export interface Indicator {
  key: IndicatorKey
  a: number
  b: number
  winner: Winner
  deltaPercent: number | null
  higherIsBetter: boolean
}

export interface ComparisonMetrics {
  indicators: Indicator[]
  plantsPerHectareDifference: number | null
  overallWinner: Winner
  basis: 'm2' | 'm2+linear'
}

// The indicators a verdict is decided on: how much stand the hectare gets and
// what it costs. The advantage rows are restatements of the same two numbers
// and would double-count, so they are excluded from the tally.
const VERDICT_KEYS: IndicatorKey[] = [
  'plantsPerHectare',
  'costPerThousandPlants',
  'efficiencyIndex',
]

const usable = (n: number) => Number.isFinite(n) && n > 0

function indicator(key: IndicatorKey, a: number, b: number, higherIsBetter: boolean): Indicator {
  if (!usable(a) || !usable(b) || a === b) {
    return { key, a, b, winner: null, deltaPercent: null, higherIsBetter }
  }
  const aWins = higherIsBetter ? a > b : a < b
  const [high, low] = a > b ? [a, b] : [b, a]
  return {
    key,
    a,
    b,
    winner: aWins ? 'a' : 'b',
    deltaPercent: ((high - low) / low) * 100,
    higherIsBetter,
  }
}

// A stored snapshot predates any field added since it was written, and a
// corrupt one must not throw inside a render — an unusable PMS yields NaN
// figures, which every indicator then reports as "no winner".
function rawOf(entry: ComparisonEntry): RawResult {
  const pms = parseNumber(entry.result?.pms ?? '')
  if (!usable(pms)) {
    return {
      pureAndViableSeedsPerM2: NaN,
      pureAndViableSeedsPerLinearM: NaN,
      establishedPlantsPerM2: NaN,
      establishedPlantsPerLinearM: NaN,
      investmentPerHectare: NaN,
      pms: NaN,
    }
  }
  return computeRawResults(entry.form, pms)
}

export function computeComparisonMetrics(a: ComparisonEntry, b: ComparisonEntry): ComparisonMetrics {
  const rawA = rawOf(a)
  const rawB = rawOf(b)

  const plantsHaA = rawA.establishedPlantsPerM2 * 10000
  const plantsHaB = rawB.establishedPlantsPerM2 * 10000
  const costPerThousandA = rawA.investmentPerHectare / (plantsHaA / 1000)
  const costPerThousandB = rawB.investmentPerHectare / (plantsHaB / 1000)

  const indicators: Indicator[] = [
    indicator('costPerHectare', rawA.investmentPerHectare, rawB.investmentPerHectare, false),
    indicator('pvsPerM2', rawA.pureAndViableSeedsPerM2, rawB.pureAndViableSeedsPerM2, true),
    indicator('plantsPerM2', rawA.establishedPlantsPerM2, rawB.establishedPlantsPerM2, true),
    indicator('plantsPerHectare', plantsHaA, plantsHaB, true),
    indicator('costPerThousandPlants', costPerThousandA, costPerThousandB, false),
    indicator('efficiencyIndex', plantsHaA / rawA.investmentPerHectare, plantsHaB / rawB.investmentPerHectare, true),
    indicator('pvsAdvantage', rawA.pureAndViableSeedsPerM2, rawB.pureAndViableSeedsPerM2, true),
    indicator('plantsAdvantage', rawA.establishedPlantsPerM2, rawB.establishedPlantsPerM2, true),
  ]

  // The per-m² figures never read plantationLineSpacing, so broadcast and
  // inline stay comparable there. The per-linear-metre ones are meaningless
  // across methods, so they exist only when both sides are inline.
  const bothInline = a.form?.plantationMethod === 'inline' && b.form?.plantationMethod === 'inline'
  if (bothInline) {
    indicators.push(
      indicator('pvsPerLinearM', rawA.pureAndViableSeedsPerLinearM, rawB.pureAndViableSeedsPerLinearM, true),
      indicator('plantsPerLinearM', rawA.establishedPlantsPerLinearM, rawB.establishedPlantsPerLinearM, true),
    )
  }

  const votes = indicators.filter((i) => VERDICT_KEYS.includes(i.key) && i.winner !== null)
  const forA = votes.filter((i) => i.winner === 'a').length
  const forB = votes.length - forA

  return {
    indicators,
    plantsPerHectareDifference:
      usable(plantsHaA) && usable(plantsHaB) ? Math.abs(plantsHaA - plantsHaB) : null,
    overallWinner: forA === forB ? null : forA > forB ? 'a' : 'b',
    basis: bothInline ? 'm2+linear' : 'm2',
  }
}
```

Add to `app/src/features/calculator/utils/index.ts`:

```ts
export * from './comparisonMetrics';
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/utils/comparisonMetrics.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Types, lint, commit**

Run: `cd app && npx tsc --noEmit && npm run lint`

```bash
git add app/src/features/calculator/utils/comparisonMetrics.ts \
        app/src/features/calculator/utils/comparisonMetrics.test.ts \
        app/src/features/calculator/utils/index.ts
git commit -m "feat(app): derive the comparison indicators

Eight indicators plus two linear-metre rows when both entries are inline,
each carrying its winner, the size of the advantage and which direction is
better. Everything recomputes from the snapshot's form and stored PMS via
computeRawResults, so no formula is re-implemented and no rounded string is
divided by another. Zero, negative, NaN and equal values take no winner
rather than reporting Infinity."
```

---

### Task 4: Area projection and break-even price

**Files:**
- Modify: `app/src/features/calculator/utils/comparisonMetrics.ts`
- Modify: `app/src/features/calculator/utils/comparisonMetrics.test.ts`

**Interfaces:**
- Consumes: `ComparisonMetrics`, `Indicator`, `Winner` (Task 3).
- Produces:
  ```ts
  export interface AreaProjection { areaHa: number; investmentDifference: number; plantsDifference: number; cheaperSide: Winner; morePlantsSide: Winner }
  export function projectOverArea(metrics: ComparisonMetrics, areaHa: number): AreaProjection | null
  export function breakEvenPricePerKg(a: ComparisonEntry, b: ComparisonEntry): { side: Winner; price: number } | null
  ```
  Task 8 consumes both.

- [ ] **Step 1: Write the failing test**

Append to `comparisonMetrics.test.ts` (reuse the `entry` helper already defined there):

```ts
import { projectOverArea, breakEvenPricePerKg } from './comparisonMetrics'

describe('projectOverArea', () => {
  it('scales both per-hectare deltas by the area', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '2', pricePerKg: '30' }),
    )
    // cost/ha: 120 vs 60 → 60 less for b. plants/ha: 400 000 vs 200 000.
    const p = projectOverArea(m, 100)!
    expect(p.investmentDifference).toBeCloseTo(6000, 6)
    expect(p.cheaperSide).toBe('b')
    expect(p.plantsDifference).toBeCloseTo(20000000, 6)
    expect(p.morePlantsSide).toBe('a')
  })

  it('returns null for zero, negative and unparseable areas', () => {
    const m = computeComparisonMetrics(
      entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' }),
      entry({ id: 'b', weightPerHectare: '2', pricePerKg: '30' }),
    )
    expect(projectOverArea(m, 0)).toBeNull()
    expect(projectOverArea(m, -5)).toBeNull()
    expect(projectOverArea(m, NaN)).toBeNull()
  })
})

describe('breakEvenPricePerKg', () => {
  it('prices the losing side down to a tie on cost per thousand plants', () => {
    // a: 4 kg/ha at R$ 30 → R$ 120/ha, 400 000 plants/ha → R$ 0,30 per 1 000.
    // b: 2 kg/ha at R$ 30 → R$ 60/ha, 200 000 plants/ha → R$ 0,30 per 1 000.
    // Make b worse on germination so it has something to break even on.
    const a = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    const b = entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30', germination: '50' })
    const be = breakEvenPricePerKg(a, b)!
    expect(be.side).toBe('b')
    // a costs 120/400 000 → 0,30 per 1 000. b has 200 000 plants/ha, so it
    // must cost 0,30 × 200 = R$ 60/ha, i.e. R$ 15/kg over 4 kg.
    expect(be.price).toBeCloseTo(15, 6)
  })

  it('always prices the side that lost on cost, whichever side that is', () => {
    // b is cheaper per 1 000 plants here, so a is the one with ground to make up.
    const a = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    const b = entry({ id: 'b', weightPerHectare: '4', pricePerKg: '10' })
    const be = breakEvenPricePerKg(a, b)!
    expect(be.side).toBe('a')
    expect(be.price).toBeCloseTo(10, 6)
  })

  it('returns null when neither side wins on cost', () => {
    const a = entry({ id: 'a', weightPerHectare: '4', pricePerKg: '30' })
    const b = entry({ id: 'b', weightPerHectare: '2', pricePerKg: '30' })
    // Both land on R$ 0,30 per 1 000 plants, so there is nothing to break even on.
    expect(breakEvenPricePerKg(a, b)).toBeNull()
  })

  it('returns null when a snapshot cannot support the arithmetic', () => {
    const a = entry({ id: 'a', weightPerHectare: '0', pricePerKg: '30' })
    const b = entry({ id: 'b', weightPerHectare: '4', pricePerKg: '30' })
    expect(breakEvenPricePerKg(a, b)).toBeNull()
  })
})
```

- [ ] **Step 2: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/utils/comparisonMetrics.test.ts`
Expected: FAIL — `projectOverArea is not a function`.

- [ ] **Step 3: Implement both**

Append to `comparisonMetrics.ts`:

```ts
export interface AreaProjection {
  areaHa: number
  investmentDifference: number
  plantsDifference: number
  cheaperSide: Winner
  morePlantsSide: Winner
}

// Percentages do not close a sale; money on the buyer's own farm does. Both
// figures are the per-hectare deltas already in `indicators`, multiplied —
// no second code path, so the projection can never disagree with the table.
export function projectOverArea(metrics: ComparisonMetrics, areaHa: number): AreaProjection | null {
  if (!usable(areaHa)) return null
  const cost = metrics.indicators.find((i) => i.key === 'costPerHectare')
  const plants = metrics.indicators.find((i) => i.key === 'plantsPerHectare')
  if (!cost || !plants) return null
  if (!usable(cost.a) || !usable(cost.b) || !usable(plants.a) || !usable(plants.b)) return null

  return {
    areaHa,
    investmentDifference: Math.abs(cost.a - cost.b) * areaHa,
    plantsDifference: Math.abs(plants.a - plants.b) * areaHa,
    cheaperSide: cost.winner,
    morePlantsSide: plants.winner,
  }
}

// The price per kg at which the losing side would tie on cost per 1 000
// established plants — the arithmetic answer to "but the other one is
// cheaper". Null when there is nothing to break even on.
export function breakEvenPricePerKg(
  a: ComparisonEntry,
  b: ComparisonEntry,
): { side: Winner; price: number } | null {
  const metrics = computeComparisonMetrics(a, b)
  const cost = metrics.indicators.find((i) => i.key === 'costPerThousandPlants')
  const plants = metrics.indicators.find((i) => i.key === 'plantsPerHectare')
  if (!cost || !plants || cost.winner === null) return null

  const loser = cost.winner === 'a' ? 'b' : 'a'
  const winningCostPerThousand = cost.winner === 'a' ? cost.a : cost.b
  const loserPlantsHa = loser === 'a' ? plants.a : plants.b
  const loserWeight = parseNumber((loser === 'a' ? a : b).form?.weightPerHectare ?? '')
  if (!usable(winningCostPerThousand) || !usable(loserPlantsHa) || !usable(loserWeight)) return null

  const price = (winningCostPerThousand * (loserPlantsHa / 1000)) / loserWeight
  if (!usable(price)) return null
  return { side: loser, price }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/utils/comparisonMetrics.test.ts`
Expected: PASS (14 tests).

- [ ] **Step 5: Types, lint, commit**

Run: `cd app && npx tsc --noEmit && npm run lint`

```bash
git add app/src/features/calculator/utils/comparisonMetrics.ts \
        app/src/features/calculator/utils/comparisonMetrics.test.ts
git commit -m "feat(app): project the comparison over an area and price the break-even

Two figures a rep can actually use: what the difference is worth across the
buyer's hectares, and what the cheaper-looking seed would have to cost per kg
to tie on cost per 1.000 established plants. Both reuse the per-hectare
deltas already computed, so neither can disagree with the indicator table."
```

---

### Task 5: `comparisonReport.ts` — the narrative

**Files:**
- Create: `app/src/features/calculator/utils/comparisonReport.ts`
- Create: `app/src/features/calculator/utils/comparisonReport.test.ts`
- Modify: `app/src/features/calculator/utils/index.ts`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`

**Interfaces:**
- Consumes: `ComparisonMetrics`, `Indicator` (Task 3).
- Produces: `buildComparisonReport(metrics, a, b, t, format): string[]` where `format: (key: IndicatorKey, value: number) => string` is supplied by the caller so the module stays free of locale and currency concerns. Task 9 renders the array.

- [ ] **Step 1: Add the report templates to all three dictionaries**

`pt.ts`, inside `comparison`:

```ts
    reportLead: '{{winner}} apresentou o melhor desempenho agronômico nesta comparação.',
    reportTie: 'Os dois cálculos se equivalem: nenhum apresentou vantagem agronômica relevante.',
    reportStand: 'São {{plants}} plantas estabelecidas por hectare a mais que {{loser}}, uma diferença de {{percent}}%.',
    reportCost: 'O custo por 1.000 plantas estabelecidas é de {{winnerCost}} contra {{loserCost}}.',
    reportPremium: 'Ainda que o investimento inicial por hectare seja maior ({{winnerInvestment}} contra {{loserInvestment}}), o custo por planta estabelecida é menor.',
    reportConclusion: 'A decisão deve considerar o valor entregue no campo — plantas estabelecidas por hectare —, e não apenas o preço de compra da semente.',
```

`en.ts`:

```ts
    reportLead: '{{winner}} delivered the better agronomic performance in this comparison.',
    reportTie: 'The two calculations are equivalent: neither showed a relevant agronomic advantage.',
    reportStand: "That is {{plants}} more established plants per hectare than {{loser}}, a difference of {{percent}}%.",
    reportCost: 'The cost per 1,000 established plants is {{winnerCost}} against {{loserCost}}.',
    reportPremium: 'Even though the initial investment per hectare is higher ({{winnerInvestment}} against {{loserInvestment}}), the cost per established plant is lower.',
    reportConclusion: 'The decision should weigh the value delivered in the field — established plants per hectare — not the seed purchase price alone.',
```

`es.ts`:

```ts
    reportLead: '{{winner}} presentó el mejor desempeño agronómico en esta comparación.',
    reportTie: 'Los dos cálculos son equivalentes: ninguno mostró una ventaja agronómica relevante.',
    reportStand: 'Son {{plants}} plantas establecidas por hectárea más que {{loser}}, una diferencia de {{percent}}%.',
    reportCost: 'El costo por 1.000 plantas establecidas es de {{winnerCost}} frente a {{loserCost}}.',
    reportPremium: 'Aunque la inversión inicial por hectárea sea mayor ({{winnerInvestment}} frente a {{loserInvestment}}), el costo por planta establecida es menor.',
    reportConclusion: 'La decisión debe considerar el valor entregado en el campo — plantas establecidas por hectárea — y no solo el precio de compra de la semilla.',
```

- [ ] **Step 2: Write the failing test**

Create `app/src/features/calculator/utils/comparisonReport.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { computeComparisonMetrics } from './comparisonMetrics'
import { buildComparisonReport } from './comparisonReport'
import { dictionaries, lookup, interpolate, type DictKey, type Language } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

function entry(id: string, weightPerHectare: string, pricePerKg: string, germination = '100'): ComparisonEntry {
  return {
    id,
    addedAt: 1,
    cultivarName: id,
    standardName: 'Revestida',
    form: {
      cultivarName: id,
      cultivarStandard: 'other',
      customPMS: '10',
      plantationMethod: 'throw',
      plantationLineSpacing: '',
      purityPoint: '100',
      viability: '100',
      germination,
      weightPerHectare,
      pricePerKg,
    },
    result: { pms: '10' },
  } as unknown as ComparisonEntry
}

const tFor = (language: Language) =>
  (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries[language], key), params)

const format = (_key: string, value: number) => value.toFixed(2)

describe('buildComparisonReport', () => {
  it('names the winner and quantifies the stand', () => {
    const a = entry('Marandu', '4', '30')
    const b = entry('Mombaça', '4', '30', '50')
    const paragraphs = buildComparisonReport(computeComparisonMetrics(a, b), a, b, tFor('pt'), format)

    expect(paragraphs[0]).toContain('Marandu')
    expect(paragraphs.join(' ')).toContain('Mombaça')
    expect(paragraphs.join(' ')).toContain('200000.00')
    expect(paragraphs.at(-1)).toBe(dictionaries.pt.comparison.reportConclusion)
    expect(paragraphs.join(' ')).not.toContain('{{')
  })

  it('adds the premium clause only when the agronomic winner also costs more per hectare', () => {
    // a: R$ 160/ha, 400 000 plants/ha, R$ 0,40 per 1 000 — wins agronomically
    // while costing more per hectare, which is the only shape the clause fits.
    const dearWinner = entry('Marandu', '4', '40')
    const cheapLoser = entry('Mombaça', '4', '30', '50')
    const withPremium = buildComparisonReport(
      computeComparisonMetrics(dearWinner, cheapLoser), dearWinner, cheapLoser, tFor('pt'), format,
    ).join(' ')
    expect(withPremium).toContain('Ainda que o investimento inicial')

    const cheapWinner = entry('Marandu', '4', '10')
    const dearLoser = entry('Mombaça', '4', '40', '50')
    // a wins on every indicator including cost per hectare, so no clause.
    const withoutPremium = buildComparisonReport(
      computeComparisonMetrics(cheapWinner, dearLoser), cheapWinner, dearLoser, tFor('pt'), format,
    ).join(' ')
    expect(withoutPremium).not.toContain('Ainda que o investimento inicial')
  })

  it('degrades to the neutral form on a tie', () => {
    const a = entry('Marandu', '4', '30')
    const b = entry('Mombaça', '4', '30')
    const paragraphs = buildComparisonReport(computeComparisonMetrics(a, b), a, b, tFor('pt'), format)
    expect(paragraphs[0]).toBe(dictionaries.pt.comparison.reportTie)
  })

  it('produces non-empty, uninterpolated prose in all three languages', () => {
    const a = entry('Marandu', '4', '30')
    const b = entry('Mombaça', '4', '30', '50')
    for (const language of ['pt', 'en', 'es'] as Language[]) {
      const paragraphs = buildComparisonReport(
        computeComparisonMetrics(a, b), a, b, tFor(language), format,
      )
      expect(paragraphs.length).toBeGreaterThan(2)
      expect(paragraphs.every((p) => p.trim().length > 0)).toBe(true)
      expect(paragraphs.join(' ')).not.toContain('{{')
    }
  })
})
```

- [ ] **Step 3: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/utils/comparisonReport.test.ts`
Expected: FAIL — cannot resolve `./comparisonReport`. If `lookup` or `interpolate` is not exported from `@/i18n`, add them to `src/i18n/index.ts`; they are declared in `LanguageContext.ts` and this is the first consumer outside the provider.

- [ ] **Step 4: Implement the module**

Create `app/src/features/calculator/utils/comparisonReport.ts`:

```ts
import type { DictKey } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'
import type { ComparisonMetrics, IndicatorKey } from './comparisonMetrics'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string
type FormatIndicator = (key: IndicatorKey, value: number) => string

// One template per sentence with interpolated numbers. A sentence assembled
// from concatenated fragments does not survive translation into Spanish or
// English, where the clause order differs.
export function buildComparisonReport(
  metrics: ComparisonMetrics,
  a: ComparisonEntry,
  b: ComparisonEntry,
  t: Translate,
  format: FormatIndicator,
): string[] {
  const conclusion = t('comparison.reportConclusion')
  if (metrics.overallWinner === null) {
    return [t('comparison.reportTie'), conclusion]
  }

  const winnerIsA = metrics.overallWinner === 'a'
  const winner = winnerIsA ? a : b
  const loser = winnerIsA ? b : a
  const pick = (key: IndicatorKey) => metrics.indicators.find((i) => i.key === key)
  const sideOf = (values: { a: number; b: number } | undefined, wantWinner: boolean) =>
    values ? (winnerIsA === wantWinner ? values.a : values.b) : NaN

  const paragraphs = [t('comparison.reportLead', { winner: winner.cultivarName })]

  const plants = pick('plantsPerHectare')
  if (plants && plants.deltaPercent !== null) {
    paragraphs.push(
      t('comparison.reportStand', {
        plants: format('plantsPerHectare', Math.abs(plants.a - plants.b)),
        loser: loser.cultivarName,
        percent: format('plantsAdvantage', plants.deltaPercent),
      }),
    )
  }

  const cost = pick('costPerThousandPlants')
  if (cost && cost.winner !== null) {
    paragraphs.push(
      t('comparison.reportCost', {
        winnerCost: format('costPerThousandPlants', sideOf(cost, true)),
        loserCost: format('costPerThousandPlants', sideOf(cost, false)),
      }),
    )
  }

  // The objection this answers is "the other one is cheaper" — so it only
  // belongs when the agronomic winner really is the pricier hectare.
  const perHectare = pick('costPerHectare')
  if (perHectare && perHectare.winner !== null && perHectare.winner !== metrics.overallWinner) {
    paragraphs.push(
      t('comparison.reportPremium', {
        winnerInvestment: format('costPerHectare', sideOf(perHectare, true)),
        loserInvestment: format('costPerHectare', sideOf(perHectare, false)),
      }),
    )
  }

  paragraphs.push(conclusion)
  return paragraphs
}
```

Add to `app/src/features/calculator/utils/index.ts`:

```ts
export * from './comparisonReport';
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/utils/comparisonReport.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 6: Types, lint, commit**

Run: `cd app && npx tsc --noEmit && npm run lint`

```bash
git add app/src/features/calculator/utils/comparisonReport.ts \
        app/src/features/calculator/utils/comparisonReport.test.ts \
        app/src/features/calculator/utils/index.ts \
        app/src/i18n/translations/pt.ts \
        app/src/i18n/translations/en.ts \
        app/src/i18n/translations/es.ts \
        app/src/i18n/index.ts
git commit -m "feat(app): generate the comparison report from the metrics

One i18n template per sentence, selected by what the numbers actually show:
the premium clause appears only when the agronomic winner is also the pricier
hectare, and a tie degrades to the neutral form instead of inventing a
recommendation. Formatting is injected, so the module knows nothing about
locales or currency."
```

---

### Task 6: Indicator labels and the presentation helpers

**Files:**
- Create: `app/src/features/calculator/components/comparisonFormat.ts`
- Create: `app/src/features/calculator/components/comparisonFormat.test.ts`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`

**Interfaces:**
- Consumes: `IndicatorKey` (Task 3).
- Produces:
  ```ts
  export const INDICATOR_LABEL_KEY: Record<IndicatorKey, DictKey>
  export function formatIndicator(key: IndicatorKey, value: number, language: Language, locale: string): string
  ```
  Tasks 7, 8 and 9 use both.

- [ ] **Step 1: Add the indicator labels to all three dictionaries**

`pt.ts`, inside `comparison`:

```ts
    indicatorsTitle: 'Indicadores',
    indicatorCostPerHectare: 'Custo por hectare',
    indicatorPvsPerM2: 'SPV por m²',
    indicatorPlantsPerM2: 'Plantas estabelecidas por m²',
    indicatorPlantsPerHectare: 'Plantas estabelecidas por hectare',
    indicatorCostPerThousandPlants: 'Custo por 1.000 plantas',
    indicatorEfficiencyIndex: 'Plantas por real investido',
    indicatorPvsAdvantage: 'Vantagem em SPV',
    indicatorPlantsAdvantage: 'Vantagem em plantas',
    indicatorPvsPerLinearM: 'SPV por metro linear',
    indicatorPlantsPerLinearM: 'Plantas por metro linear',
    betterLabel: 'melhor',
    basisNote: 'Métodos de plantio diferentes; a comparação usa a base por m².',
```

`en.ts`:

```ts
    indicatorsTitle: 'Indicators',
    indicatorCostPerHectare: 'Cost per hectare',
    indicatorPvsPerM2: 'PVS per m²',
    indicatorPlantsPerM2: 'Established plants per m²',
    indicatorPlantsPerHectare: 'Established plants per hectare',
    indicatorCostPerThousandPlants: 'Cost per 1,000 plants',
    indicatorEfficiencyIndex: 'Plants per unit invested',
    indicatorPvsAdvantage: 'PVS advantage',
    indicatorPlantsAdvantage: 'Plant advantage',
    indicatorPvsPerLinearM: 'PVS per linear metre',
    indicatorPlantsPerLinearM: 'Plants per linear metre',
    betterLabel: 'better',
    basisNote: 'Different plantation methods; the comparison uses the per-m² basis.',
```

`es.ts`:

```ts
    indicatorsTitle: 'Indicadores',
    indicatorCostPerHectare: 'Costo por hectárea',
    indicatorPvsPerM2: 'SPV por m²',
    indicatorPlantsPerM2: 'Plantas establecidas por m²',
    indicatorPlantsPerHectare: 'Plantas establecidas por hectárea',
    indicatorCostPerThousandPlants: 'Costo por 1.000 plantas',
    indicatorEfficiencyIndex: 'Plantas por unidad invertida',
    indicatorPvsAdvantage: 'Ventaja en SPV',
    indicatorPlantsAdvantage: 'Ventaja en plantas',
    indicatorPvsPerLinearM: 'SPV por metro lineal',
    indicatorPlantsPerLinearM: 'Plantas por metro lineal',
    betterLabel: 'mejor',
    basisNote: 'Métodos de siembra diferentes; la comparación usa la base por m².',
```

- [ ] **Step 2: Write the failing test**

Create `app/src/features/calculator/components/comparisonFormat.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { formatIndicator, INDICATOR_LABEL_KEY } from './comparisonFormat'
import { dictionaries, lookup } from '@/i18n'

describe('formatIndicator', () => {
  it('prints money as currency', () => {
    expect(formatIndicator('costPerHectare', 1250, 'pt', 'pt-BR')).toBe('R$ 1.250,00')
  })

  it('prints plants per hectare as a whole number', () => {
    expect(formatIndicator('plantsPerHectare', 400000.4, 'pt', 'pt-BR')).toBe('400.000')
  })

  it('prints per-m² counts with one decimal', () => {
    expect(formatIndicator('pvsPerM2', 40.44, 'pt', 'pt-BR')).toBe('40,4')
  })

  it('prints an em dash for an unusable value', () => {
    expect(formatIndicator('pvsPerM2', NaN, 'pt', 'pt-BR')).toBe('—')
    expect(formatIndicator('costPerHectare', Infinity, 'pt', 'pt-BR')).toBe('—')
  })
})

describe('INDICATOR_LABEL_KEY', () => {
  it('resolves every indicator to a real key in all three dictionaries', () => {
    for (const key of Object.values(INDICATOR_LABEL_KEY)) {
      for (const dict of Object.values(dictionaries)) {
        expect(lookup(dict, key)).toBeTruthy()
      }
    }
  })
})
```

- [ ] **Step 3: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/components/comparisonFormat.test.ts`
Expected: FAIL — cannot resolve `./comparisonFormat`.

- [ ] **Step 4: Implement**

Create `app/src/features/calculator/components/comparisonFormat.ts`:

```ts
import { formatCurrency, toLocaleFormat } from '@/utils/formatting'
import type { DictKey, Language } from '@/i18n'
// Straight from the module, not the feature barrel: ComparisonPage.test.tsx
// mocks that barrel, and a component reaching through it picks up the mock.
import type { IndicatorKey } from '../utils/comparisonMetrics'

export const INDICATOR_LABEL_KEY: Record<IndicatorKey, DictKey> = {
  costPerHectare: 'comparison.indicatorCostPerHectare',
  pvsPerM2: 'comparison.indicatorPvsPerM2',
  plantsPerM2: 'comparison.indicatorPlantsPerM2',
  plantsPerHectare: 'comparison.indicatorPlantsPerHectare',
  costPerThousandPlants: 'comparison.indicatorCostPerThousandPlants',
  efficiencyIndex: 'comparison.indicatorEfficiencyIndex',
  pvsAdvantage: 'comparison.indicatorPvsAdvantage',
  plantsAdvantage: 'comparison.indicatorPlantsAdvantage',
  pvsPerLinearM: 'comparison.indicatorPvsPerLinearM',
  plantsPerLinearM: 'comparison.indicatorPlantsPerLinearM',
}

const MONEY: IndicatorKey[] = ['costPerHectare', 'costPerThousandPlants']
const WHOLE: IndicatorKey[] = ['plantsPerHectare']

// An unusable indicator prints an em dash rather than NaN or Infinity — one
// broken row must never look like a real number.
export function formatIndicator(
  key: IndicatorKey,
  value: number,
  language: Language,
  locale: string,
): string {
  if (!Number.isFinite(value)) return '—'
  if (MONEY.includes(key)) return formatCurrency(value, language)
  if (WHOLE.includes(key)) return toLocaleFormat(value, locale, 0, 0)
  return toLocaleFormat(value, locale, 0, 1)
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/components/comparisonFormat.test.ts`
Expected: PASS (5 tests). If the currency assertion fails on a non-breaking space, match the actual output — `Intl` uses U+00A0 in some builds; assert with the character the runtime produced rather than loosening the test.

- [ ] **Step 6: Types, lint, commit**

Run: `cd app && npx tsc --noEmit && npm run lint`

```bash
git add app/src/features/calculator/components/comparisonFormat.ts \
        app/src/features/calculator/components/comparisonFormat.test.ts \
        app/src/i18n/translations/pt.ts \
        app/src/i18n/translations/en.ts \
        app/src/i18n/translations/es.ts
git commit -m "feat(app): label and format the comparison indicators

One label key per indicator in three languages, and one formatter deciding
currency, whole numbers or one decimal per indicator — so no component picks
a number format by hand and an unusable value prints an em dash everywhere."
```

---

### Task 7: `ComparisonDashboard` — the indicator rows and table

**Files:**
- Create: `app/src/features/calculator/components/ComparisonDashboard.tsx`
- Create: `app/src/features/calculator/components/ComparisonDashboard.test.tsx`
- Modify: `app/scripts/migrated-files.json`

**Interfaces:**
- Consumes: `ComparisonMetrics`, `Indicator` (Task 3), `breakEvenPricePerKg` (Task 4), `INDICATOR_LABEL_KEY`, `formatIndicator` (Task 6).
- Produces: `<ComparisonDashboard metrics={...} a={...} b={...} />`. Task 9 mounts it.

- [ ] **Step 1: Add the break-even note to all three dictionaries**

`pt.ts`: `breakEvenNote: '{{cultivar}} teria de custar {{price}}/kg para empatar.'`
`en.ts`: `breakEvenNote: '{{cultivar}} would have to cost {{price}}/kg to break even.'`
`es.ts`: `breakEvenNote: '{{cultivar}} tendría que costar {{price}}/kg para empatar.'`

- [ ] **Step 2: Write the failing test**

Create `app/src/features/calculator/components/ComparisonDashboard.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
// render() from @/test/utils already wraps Provider (Chakra) and
// LanguageProvider — wrapping again mounts two dictionaries.
import { render, screen } from '@/test/utils'
import { computeComparisonMetrics } from '../utils/comparisonMetrics'
import { ComparisonDashboard } from './ComparisonDashboard'
import type { ComparisonEntry } from '@/features/calculator'

function entry(id: string, weightPerHectare: string, pricePerKg: string, germination = '100'): ComparisonEntry {
  return {
    id,
    addedAt: 1,
    cultivarName: id,
    standardName: 'Revestida',
    form: {
      cultivarName: id,
      cultivarStandard: 'other',
      customPMS: '10',
      plantationMethod: 'throw',
      plantationLineSpacing: '',
      purityPoint: '100',
      viability: '100',
      germination,
      weightPerHectare,
      pricePerKg,
    },
    result: { pms: '10' },
  } as unknown as ComparisonEntry
}

function renderDashboard(a: ComparisonEntry, b: ComparisonEntry) {
    return render(<ComparisonDashboard metrics={computeComparisonMetrics(a, b)} a={a} b={b} />)
}

describe('ComparisonDashboard', () => {
    it('marks the winning side and only the winning side', () => {
        renderDashboard(entry('Marandu', '4', '30'), entry('Mombaça', '4', '30', '50'))

        const row = screen.getByTestId('indicator-plantsPerHectare')
        const winners = row.querySelectorAll('[data-winner="true"]')
        expect(winners).toHaveLength(1)
        expect(winners[0].textContent).toContain('melhor')
        expect(row.querySelectorAll('[data-loser]')).toHaveLength(0)
    })

    it('renders every indicator the metrics carry', () => {
        renderDashboard(entry('Marandu', '4', '30'), entry('Mombaça', '4', '30', '50'))
        expect(screen.getByTestId('indicator-costPerHectare')).toBeInTheDocument()
        expect(screen.getByTestId('indicator-costPerThousandPlants')).toBeInTheDocument()
        expect(screen.queryByTestId('indicator-pvsPerLinearM')).toBeNull()
    })

    it('states the basis when the two plantation methods differ', () => {
        const inline = entry('Mombaça', '4', '30', '50')
        inline.form.plantationMethod = 'inline'
        inline.form.plantationLineSpacing = '50'
        renderDashboard(entry('Marandu', '4', '30'), inline)
        expect(screen.getByText(/base por m²/i)).toBeInTheDocument()
    })

    it('prints an em dash instead of a number for an unusable indicator', () => {
        renderDashboard(entry('Marandu', '0', '30'), entry('Mombaça', '4', '30'))
        expect(screen.getAllByText('—').length).toBeGreaterThan(0)
    })
})
```

- [ ] **Step 3: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/components/ComparisonDashboard.test.tsx`
Expected: FAIL — cannot resolve `./ComparisonDashboard`.

- [ ] **Step 4: Implement the component**

Create `app/src/features/calculator/components/ComparisonDashboard.tsx`:

```tsx
import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import { MdArrowDownward, MdArrowUpward } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { breakEvenPricePerKg, type ComparisonMetrics, type Indicator } from '../utils/comparisonMetrics'
import { formatCurrency } from '@/utils/formatting'
import { INDICATOR_LABEL_KEY, formatIndicator } from './comparisonFormat'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonDashboardProps {
    metrics: ComparisonMetrics
    a: ComparisonEntry
    b: ComparisonEntry
}

export function ComparisonDashboard({ metrics, a, b }: ComparisonDashboardProps) {
    const { t, language, locale } = useLanguage()
    const breakEven = breakEvenPricePerKg(a, b)

    return (
        <Stack gap={4}>
            <Text textStyle="sectionTitle" color="text">
                {t('comparison.indicatorsTitle')}
            </Text>

            {metrics.basis === 'm2' && (
                <Text textStyle="bodySm" color="muted">
                    {t('comparison.basisNote')}
                </Text>
            )}

            <Stack gap={3}>
                {metrics.indicators.map((indicator) => (
                    <IndicatorRow
                        key={indicator.key}
                        indicator={indicator}
                        label={t(INDICATOR_LABEL_KEY[indicator.key])}
                        format={(value: number) => formatIndicator(indicator.key, value, language, locale)}
                        better={t('comparison.betterLabel')}
                        footnote={
                            indicator.key === 'costPerThousandPlants' && breakEven
                                ? t('comparison.breakEvenNote', {
                                      cultivar: (breakEven.side === 'a' ? a : b).cultivarName,
                                      price: formatCurrency(breakEven.price, language),
                                  })
                                : null
                        }
                    />
                ))}
            </Stack>
        </Stack>
    )
}

function IndicatorRow({
    indicator,
    label,
    format,
    better,
    footnote,
}: {
    indicator: Indicator
    label: string
    format: (value: number) => string
    better: string
    footnote: string | null
}) {
    return (
        <Box data-testid={`indicator-${indicator.key}`}>
            <Text textStyle="label" color="muted" mb={2}>
                {label}
            </Text>
            <Flex gap={2}>
                <IndicatorValue
                    value={format(indicator.a)}
                    isWinner={indicator.winner === 'a'}
                    delta={indicator.deltaPercent}
                    higherIsBetter={indicator.higherIsBetter}
                    better={better}
                />
                <IndicatorValue
                    value={format(indicator.b)}
                    isWinner={indicator.winner === 'b'}
                    delta={indicator.deltaPercent}
                    higherIsBetter={indicator.higherIsBetter}
                    better={better}
                />
            </Flex>
            {footnote && (
                <Text textStyle="bodySm" color="muted" mt={2}>
                    {footnote}
                </Text>
            )}
        </Box>
    )
}

// Only the winner is marked. Both entries can be Sator cultivars, so a red
// "loser" cell would attack the catalogue; and the arrow plus the word carry
// the signal where the tint cannot (colour blindness, grayscale print).
function IndicatorValue({
    value,
    isWinner,
    delta,
    higherIsBetter,
    better,
}: {
    value: string
    isWinner: boolean
    delta: number | null
    higherIsBetter: boolean
    better: string
}) {
    const Arrow = higherIsBetter ? MdArrowUpward : MdArrowDownward

    return (
        <Box
            flex="1"
            minW={0}
            p={3}
            borderRadius="control"
            bg={isWinner ? 'successContainer' : 'surfaceContainer.low'}
            color={isWinner ? 'onSuccessContainer' : 'text'}
            data-winner={isWinner ? 'true' : undefined}
        >
            <Text textStyle="body" fontVariantNumeric="tabular-nums">
                {value}
            </Text>
            {isWinner && delta !== null && (
                <Flex align="center" gap={1} mt={1}>
                    <Arrow size={14} />
                    <Text textStyle="label">
                        {delta.toFixed(1).replace('.', ',')}% {better}
                    </Text>
                </Flex>
            )}
        </Box>
    )
}
```

The `md`-and-up `Table` variant is deliberately **not** built here: the stacked pair reads correctly at every width, and adding Chakra's `Table` (unused elsewhere in `app/`) for a two-column layout costs bundle weight for no comprehension gain. Task 9's browser gate is where that decision is checked at 1440; if the rows look lost there, add the `Table` then, with the chunk delta measured.

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/components/ComparisonDashboard.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 6: Add the file to the token allowlist**

Add `"src/features/calculator/components/ComparisonDashboard.tsx"` to `app/scripts/migrated-files.json`, then run `cd app && npm run check:tokens`.
Expected: clean. A failure here names the exact offending line — fix the token, never the allowlist.

- [ ] **Step 7: Types, lint, commit**

Run: `cd app && npx tsc --noEmit && npm run lint`

```bash
git add app/src/features/calculator/components/ComparisonDashboard.tsx \
        app/src/features/calculator/components/ComparisonDashboard.test.tsx \
        app/scripts/migrated-files.json \
        app/src/i18n/translations/pt.ts \
        app/src/i18n/translations/en.ts \
        app/src/i18n/translations/es.ts
git commit -m "feat(app): render the comparison indicators

One row per indicator, the two values side by side, the winner tinted and
carrying an arrow, the percentage and the word 'melhor' — the loser stays
plain, because both entries can be ours. The cost row carries the break-even
price, and a mixed-method pair states that the basis is per m²."
```

---

### Task 8: `ComparisonVerdict` and `ComparisonSubjects`

**Files:**
- Create: `app/src/features/calculator/components/ComparisonSubjects.tsx`
- Create: `app/src/features/calculator/components/ComparisonVerdict.tsx`
- Create: `app/src/features/calculator/components/ComparisonVerdict.test.tsx`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`
- Modify: `app/scripts/migrated-files.json`

**Interfaces:**
- Consumes: `ComparisonMetrics`, `projectOverArea` (Tasks 3–4), `formatIndicator` (Task 6).
- Produces: `<ComparisonSubjects a={...} b={...} onRemove={(id) => void} />` and `<ComparisonVerdict metrics={...} a={...} b={...} />`. Task 9 mounts both.

- [ ] **Step 1: Add the verdict copy to all three dictionaries**

`pt.ts`:

```ts
    verdictWinner: '{{cultivar}} entrega mais por hectare',
    verdictTie: 'Os dois cálculos se equivalem',
    areaProjection: 'Em {{area}} ha: {{money}} a menos com {{cheaper}} e {{plants}} plantas a mais com {{stronger}}.',
    subjectLabel: 'Cálculo {{letter}}',
```

`en.ts`:

```ts
    verdictWinner: '{{cultivar}} delivers more per hectare',
    verdictTie: 'The two calculations are equivalent',
    areaProjection: 'Over {{area}} ha: {{money}} less with {{cheaper}} and {{plants}} more plants with {{stronger}}.',
    subjectLabel: 'Calculation {{letter}}',
```

`es.ts`:

```ts
    verdictWinner: '{{cultivar}} entrega más por hectárea',
    verdictTie: 'Los dos cálculos son equivalentes',
    areaProjection: 'En {{area}} ha: {{money}} menos con {{cheaper}} y {{plants}} plantas más con {{stronger}}.',
    subjectLabel: 'Cálculo {{letter}}',
```

- [ ] **Step 2: Write the failing test**

Create `app/src/features/calculator/components/ComparisonVerdict.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { computeComparisonMetrics } from '../utils/comparisonMetrics'
import { ComparisonVerdict } from './ComparisonVerdict'
import type { ComparisonEntry } from '@/features/calculator'

function entry(id: string, weightPerHectare: string, pricePerKg: string, germination = '100'): ComparisonEntry {
  return {
    id,
    addedAt: 1,
    cultivarName: id,
    standardName: 'Revestida',
    form: {
      cultivarName: id,
      cultivarStandard: 'other',
      customPMS: '10',
      plantationMethod: 'throw',
      plantationLineSpacing: '',
      purityPoint: '100',
      viability: '100',
      germination,
      weightPerHectare,
      pricePerKg,
    },
    result: { pms: '10' },
  } as unknown as ComparisonEntry
}

function renderVerdict(a: ComparisonEntry, b: ComparisonEntry) {
    return render(<ComparisonVerdict metrics={computeComparisonMetrics(a, b)} a={a} b={b} />)
}

describe('ComparisonVerdict', () => {
    it('names the winner in the headline', () => {
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '4', '30', '50'))
        expect(screen.getByText(/Marandu entrega mais/)).toBeInTheDocument()
    })

    it('leads with cost per thousand plants, then plants per hectare, then PVS', () => {
        // Weight and germination both differ, so all three heroes have a delta:
        // PVS 40 vs 30, plants/ha 400 000 vs 150 000, cost/1 000 R$ 0,30 vs 0,60.
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '3', '30', '50'))
        const order = screen.getAllByTestId(/^hero-/).map((el) => el.getAttribute('data-testid'))
        expect(order).toEqual(['hero-costPerThousandPlants', 'hero-plantsPerHectare', 'hero-pvsPerM2'])
    })

    it('says the two are equivalent instead of picking a winner on a tie', () => {
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '4', '30'))
        expect(screen.getByText(/se equivalem/)).toBeInTheDocument()
    })

    it('shows no projection until a positive area is typed', async () => {
        const user = userEvent.setup()
        renderVerdict(entry('Marandu', '4', '30'), entry('Mombaça', '2', '30'))
        expect(screen.queryByTestId('area-projection')).toBeNull()

        // Field.Root's label/input association is not what this test is about;
        // NumericField's testId prop addresses the input directly.
        await user.type(screen.getByTestId('comparison-area'), '100')
        expect(screen.getByTestId('area-projection')).toHaveTextContent(/100/)
    })
})
```

- [ ] **Step 3: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/components/ComparisonVerdict.test.tsx`
Expected: FAIL — cannot resolve `./ComparisonVerdict`.

- [ ] **Step 4: Implement both components**

Create `app/src/features/calculator/components/ComparisonSubjects.tsx`:

```tsx
import { CloseButton, Flex, Stack, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonSubjectsProps {
    entries: ComparisonEntry[]
    onRemove: (id: string) => void
}

// The only surface that states the A/B letters: everything below argues by
// cultivar name, because "A" means nothing to a buyer.
export function ComparisonSubjects({ entries, onRemove }: ComparisonSubjectsProps) {
    const { t } = useLanguage()

    return (
        <Stack gap={2}>
            {entries.map((entry, index) => (
                <Flex
                    key={entry.id}
                    align="center"
                    justify="space-between"
                    gap={3}
                    px={3}
                    py={2}
                    borderRadius="control"
                    bg="surfaceContainer.low"
                >
                    <Flex align="baseline" gap={2} minW={0}>
                        <Text textStyle="label" color="muted" flexShrink={0}>
                            {t('comparison.subjectLabel', { letter: index === 0 ? 'A' : 'B' })}
                        </Text>
                        <Text textStyle="body" color="text" truncate translate="no">
                            {entry.cultivarName}
                        </Text>
                        <Text textStyle="bodySm" color="muted" truncate>
                            {entry.standardName || t('calculator.standardOther')}
                        </Text>
                        {/* Two inline entries can differ only in row spacing, and
                            that is what makes their per-linear-metre rows differ. */}
                        {entry.form?.plantationMethod === 'inline' && entry.form?.plantationLineSpacing && (
                            <Text textStyle="bodySm" color="muted" flexShrink={0}>
                                {entry.form.plantationLineSpacing} cm
                            </Text>
                        )}
                    </Flex>
                    <CloseButton
                        size="sm"
                        aria-label={t('comparison.removeLabel')}
                        onClick={() => onRemove(entry.id)}
                    />
                </Flex>
            ))}
        </Stack>
    )
}
```

Create `app/src/features/calculator/components/ComparisonVerdict.tsx`:

```tsx
import { useState } from 'react'
import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import { MdArrowDownward, MdArrowUpward } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { formatCurrency, toLocaleFormat } from '@/utils/formatting'
import { parseNumber } from '@/utils/numbers'
import { projectOverArea, type ComparisonMetrics, type IndicatorKey } from '../utils/comparisonMetrics'
import { formatIndicator } from './comparisonFormat'
import { NumericField } from './NumericField'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonVerdictProps {
    metrics: ComparisonMetrics
    a: ComparisonEntry
    b: ComparisonEntry
}

// Benefit first: money per outcome, then the stand it buys, then the seed
// figure that explains both. PVS is the mechanism, not the argument.
const HERO_KEYS: IndicatorKey[] = ['costPerThousandPlants', 'plantsPerHectare', 'pvsPerM2']

export function ComparisonVerdict({ metrics, a, b }: ComparisonVerdictProps) {
    const { t, language, locale } = useLanguage()
    const [areaInput, setAreaInput] = useState('')

    const winner = metrics.overallWinner === 'a' ? a : metrics.overallWinner === 'b' ? b : null
    const projection = projectOverArea(metrics, parseNumber(areaInput))

    return (
        <Stack gap={4} p={4} borderRadius="surface" bg="surfaceContainer.low">
            <Text textStyle="pageTitle" color="text">
                {winner
                    ? t('comparison.verdictWinner', { cultivar: winner.cultivarName })
                    : t('comparison.verdictTie')}
            </Text>

            <Flex gap={3} wrap="wrap">
                {HERO_KEYS.map((key) => {
                    const indicator = metrics.indicators.find((i) => i.key === key)
                    if (!indicator || indicator.deltaPercent === null) return null
                    const Arrow = indicator.higherIsBetter ? MdArrowUpward : MdArrowDownward
                    return (
                        <Flex key={key} data-testid={`hero-${key}`} align="center" gap={1}>
                            <Arrow size={16} />
                            <Text textStyle="metric" color="text">
                                {toLocaleFormat(indicator.deltaPercent, locale, 0, 1)}%
                            </Text>
                            <Text textStyle="label" color="muted">
                                {formatIndicator(key, indicator.winner === 'a' ? indicator.a : indicator.b, language, locale)}
                            </Text>
                        </Flex>
                    )
                })}
            </Flex>

            <Box>
                <NumericField
                    testId="comparison-area"
                    label={t('calculator.areaLabel')}
                    placeholder={t('calculator.valuePlaceholder')}
                    value={areaInput}
                    onChange={setAreaInput}
                    unit="ha"
                    onEnter="blur"
                />
            </Box>

            {projection && projection.cheaperSide && projection.morePlantsSide && (
                <Text data-testid="area-projection" textStyle="body" color="text">
                    {t('comparison.areaProjection', {
                        area: toLocaleFormat(projection.areaHa, locale, 0, 1),
                        money: formatCurrency(projection.investmentDifference, language),
                        cheaper: (projection.cheaperSide === 'a' ? a : b).cultivarName,
                        plants: toLocaleFormat(projection.plantsDifference, locale, 0, 0),
                        stronger: (projection.morePlantsSide === 'a' ? a : b).cultivarName,
                    })}
                </Text>
            )}
        </Stack>
    )
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/components/ComparisonVerdict.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 6: Allowlist, types, lint, commit**

Add both new component paths to `app/scripts/migrated-files.json`.
Run: `cd app && npm run check:tokens && npx tsc --noEmit && npm run lint`

```bash
git add app/src/features/calculator/components/ComparisonSubjects.tsx \
        app/src/features/calculator/components/ComparisonVerdict.tsx \
        app/src/features/calculator/components/ComparisonVerdict.test.tsx \
        app/scripts/migrated-files.json \
        app/src/i18n/translations/pt.ts \
        app/src/i18n/translations/en.ts \
        app/src/i18n/translations/es.ts
git commit -m "feat(app): lead the comparison with a verdict

The headline names the winner, the three hero deltas run cost per 1.000
plants, plants per hectare, then PVS — money and stand before mechanism — and
an optional hectare field turns the per-hectare deltas into absolute money and
plants on the buyer's own farm. A tie says so instead of picking a side."
```

---

### Task 9: Assemble the page — report, details disclosure, browser gate

**Files:**
- Create: `app/src/features/calculator/components/ComparisonReport.tsx`
- Create: `app/src/features/calculator/components/ComparisonDetails.tsx`
- Modify: `app/src/features/calculator/components/ComparisonPage.tsx`
- Modify: `app/src/features/calculator/components/ComparisonPage.test.tsx`
- Modify: `app/src/features/calculator/components/index.ts`
- Modify: `app/scripts/migrated-files.json`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`
- Modify: `docs/STATUS.md`

**Interfaces:**
- Consumes: everything from Tasks 3–8.
- Produces: the finished `/comparison` screen.

- [ ] **Step 1: Add the remaining copy to all three dictionaries**

`pt.ts`: `reportTitle: 'Relatório'`, `detailsTitle: 'Dados dos cálculos'`, `addSecondHint: 'Adicione um segundo cálculo para ver a comparação.'`
`en.ts`: `reportTitle: 'Report'`, `detailsTitle: 'Calculation data'`, `addSecondHint: 'Add a second calculation to see the comparison.'`
`es.ts`: `reportTitle: 'Informe'`, `detailsTitle: 'Datos de los cálculos'`, `addSecondHint: 'Agrega un segundo cálculo para ver la comparación.'`

- [ ] **Step 2: Write the failing test**

Replace the body of `describe('ComparisonPage')` in `app/src/features/calculator/components/ComparisonPage.test.tsx`, keeping the existing mock setup and `renderComparisonPage` helper. Extend `oneComparison()` into a two-entry fixture with full forms:

```tsx
function comparisonEntry(id: string, cultivarName: string, weightPerHectare: string, germination: string) {
    return {
        id,
        addedAt: 1,
        cultivarName,
        standardName: 'Podium',
        form: {
            cultivarName,
            cultivarStandard: 'other',
            customPMS: '10',
            plantationMethod: 'throw',
            plantationLineSpacing: '',
            purityPoint: '100',
            viability: '100',
            germination,
            weightPerHectare,
            pricePerKg: '30',
        },
        result: { pms: '10' },
    }
}

const twoComparisons = () => [
    comparisonEntry('a', 'Marandu', '4', '100'),
    comparisonEntry('b', 'Mombaça', '4', '50'),
]
```

```tsx
describe('ComparisonPage', () => {
    it('leads with the verdict and keeps the calculation data collapsed', () => {
        useComparisonsMock.mockReturnValue({ comparisons: twoComparisons(), removeComparison, clearComparisons })
        renderComparisonPage()

        expect(screen.getByText(/Marandu entrega mais/)).toBeInTheDocument()
        // The disclosure's content is not rendered until it is opened.
        expect(screen.queryByText('Padrão: Podium')).toBeNull()
        expect(screen.getByRole('button', { name: /Dados dos cálculos/i })).toBeInTheDocument()
    })

    it('reveals both calculation cards when the disclosure is opened', async () => {
        const user = userEvent.setup()
        useComparisonsMock.mockReturnValue({ comparisons: twoComparisons(), removeComparison, clearComparisons })
        renderComparisonPage()

        await user.click(screen.getByRole('button', { name: /Dados dos cálculos/i }))
        expect(await screen.findAllByText('Padrão: Podium')).toHaveLength(2)
    })

    it('renders the report paragraphs', () => {
        useComparisonsMock.mockReturnValue({ comparisons: twoComparisons(), removeComparison, clearComparisons })
        renderComparisonPage()
        expect(screen.getByText(/valor entregue no campo/)).toBeInTheDocument()
    })

    it('asks for a second calculation when only one is held', () => {
        useComparisonsMock.mockReturnValue({
            comparisons: [comparisonEntry('a', 'Marandu', '4', '100')],
            removeComparison,
            clearComparisons,
        })
        renderComparisonPage()

        expect(screen.getByText(/Adicione um segundo cálculo/)).toBeInTheDocument()
        expect(screen.queryByText(/entrega mais/)).toBeNull()
    })

    it('keeps the empty state when nothing is held', () => {
        useComparisonsMock.mockReturnValue({ comparisons: [], removeComparison, clearComparisons })
        renderComparisonPage()
        expect(screen.getByText('Nenhuma comparação ainda')).toBeInTheDocument()
    })

    it('clears every entry from the header button', async () => {
        const user = userEvent.setup()
        useComparisonsMock.mockReturnValue({ comparisons: twoComparisons(), removeComparison, clearComparisons })
        renderComparisonPage()

        await user.click(screen.getByRole('button', { name: 'Limpar comparação' }))
        expect(clearComparisons).toHaveBeenCalledOnce()
    })
})
```

The existing `vi.mock('@/features/calculator', ...)` factory must now also re-export the pieces `ComparisonPage` pulls from the barrel. Extend it:

```tsx
vi.mock('@/features/calculator', async () => {
    const { ComparisonCard } = await import('./ComparisonCard')
    const metrics = await import('../utils/comparisonMetrics')
    const report = await import('../utils/comparisonReport')
    return { ComparisonCard, useComparisons: useComparisonsMock, ...metrics, ...report }
})
```

- [ ] **Step 3: Run the test and read the failure reason**

Run: `cd app && npx vitest run src/features/calculator/components/ComparisonPage.test.tsx`
Expected: FAIL — no verdict text; the page still renders a grid of cards.

- [ ] **Step 4: Implement the two remaining components**

Create `app/src/features/calculator/components/ComparisonReport.tsx`:

```tsx
import { Box, Stack, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'

interface ComparisonReportProps {
    paragraphs: string[]
}

export function ComparisonReport({ paragraphs }: ComparisonReportProps) {
    const { t } = useLanguage()

    return (
        <Box p={4} borderRadius="surface" bg="surface" borderWidth="1px" borderColor="border">
            <Text textStyle="sectionTitle" color="text" mb={3}>
                {t('comparison.reportTitle')}
            </Text>
            <Stack gap={3}>
                {paragraphs.map((paragraph) => (
                    <Text key={paragraph} textStyle="body" color="text">
                        {paragraph}
                    </Text>
                ))}
            </Stack>
        </Box>
    )
}
```

Create `app/src/features/calculator/components/ComparisonDetails.tsx`:

```tsx
import { Collapsible, Flex, SimpleGrid, Text } from '@chakra-ui/react'
import { MdExpandMore } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { ComparisonCard } from './ComparisonCard'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonDetailsProps {
    entries: ComparisonEntry[]
    onRemove: (id: string) => void
    defaultOpen?: boolean
}

// A disclosure, not a select: the two calculations must stay simultaneous —
// the screen exists to hold them side by side — while costing no vertical
// space above the verdict until someone asks for the inputs.
export function ComparisonDetails({ entries, onRemove, defaultOpen = false }: ComparisonDetailsProps) {
    const { t } = useLanguage()

    return (
        <Collapsible.Root defaultOpen={defaultOpen}>
            <Collapsible.Trigger asChild>
                <Flex
                    as="button"
                    align="center"
                    gap={2}
                    w="full"
                    px={3}
                    py={3}
                    borderRadius="control"
                    bg="surfaceContainer.low"
                    color="text"
                >
                    <MdExpandMore size={18} />
                    <Text textStyle="label">{t('comparison.detailsTitle')}</Text>
                </Flex>
            </Collapsible.Trigger>
            <Collapsible.Content>
                <SimpleGrid columns={{ base: 1, md: 2 }} gap={4} pt={4}>
                    {entries.map((entry) => (
                        <ComparisonCard key={entry.id} entry={entry} onRemove={onRemove} />
                    ))}
                </SimpleGrid>
            </Collapsible.Content>
        </Collapsible.Root>
    )
}
```

- [ ] **Step 5: Rewrite `ComparisonPage.tsx`**

```tsx
import { useMemo } from 'react'
import { Box, Button, Heading, HStack, Stack, Text } from '@chakra-ui/react'
import { useNavigate } from 'react-router-dom'
import { MdOutlineBalance } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { EmptyState } from '@/components/common'
import {
    computeComparisonMetrics,
    buildComparisonReport,
    useComparisons,
} from '@/features/calculator'
import { formatIndicator } from './comparisonFormat'
import { ComparisonDashboard } from './ComparisonDashboard'
import { ComparisonDetails } from './ComparisonDetails'
import { ComparisonReport } from './ComparisonReport'
import { ComparisonSubjects } from './ComparisonSubjects'
import { ComparisonVerdict } from './ComparisonVerdict'

export function ComparisonPage() {
    const { t, language, locale } = useLanguage()
    const navigate = useNavigate()
    const { comparisons, removeComparison, clearComparisons } = useComparisons()

    const [a, b] = comparisons
    // A snapshot is frozen once added, so the entry objects only change
    // identity when one is added or removed — which is exactly when the
    // metrics and the report should recompute.
    const metrics = useMemo(() => (a && b ? computeComparisonMetrics(a, b) : null), [a, b])
    const report = useMemo(
        () =>
            metrics && a && b
                ? buildComparisonReport(metrics, a, b, t, (key, value) =>
                      formatIndicator(key, value, language, locale),
                  )
                : [],
        [metrics, a, b, t, language, locale],
    )

    if (comparisons.length === 0) {
        return (
            <EmptyState
                icon={MdOutlineBalance}
                title={t('comparison.emptyTitle')}
                description={t('comparison.empty')}
                action={{ label: t('calculator.calculateButton'), onClick: () => navigate('/') }}
            />
        )
    }

    return (
        <Box>
            <HStack justify="space-between" align="center" mb={4}>
                <Heading textStyle="sectionTitle" color="text">{t('comparison.title')}</Heading>
                <Button size="xs" variant="outline" onClick={clearComparisons}>
                    {t('comparison.clearAll')}
                </Button>
            </HStack>

            <Stack gap={6}>
                <ComparisonSubjects entries={comparisons} onRemove={removeComparison} />

                {metrics && a && b ? (
                    <>
                        <ComparisonVerdict metrics={metrics} a={a} b={b} />
                        <ComparisonDashboard metrics={metrics} a={a} b={b} />
                        <ComparisonReport paragraphs={report} />
                    </>
                ) : (
                    <Text textStyle="body" color="muted">
                        {t('comparison.addSecondHint')}
                    </Text>
                )}

                <ComparisonDetails
                    entries={comparisons}
                    onRemove={removeComparison}
                    defaultOpen={comparisons.length < 2}
                />
            </Stack>
        </Box>
    )
}
```

`components/index.ts` — export the new presentation components (`ComparisonSubjects`, `ComparisonVerdict`, `ComparisonDashboard`, `ComparisonReport`, `ComparisonDetails`, `comparisonFormat`). `ComparisonPage` itself stays **out** of the barrel exactly as it is today: it is a lazily-loaded route, and a re-export puts it back in the entry chunk and silently kills the split.

- [ ] **Step 6: Run the test to verify it passes**

Run: `cd app && npx vitest run src/features/calculator/components/ComparisonPage.test.tsx`
Expected: PASS (6 tests).

- [ ] **Step 7: Full suite, allowlist, types, lint, build**

Add `ComparisonReport.tsx` and `ComparisonDetails.tsx` to `app/scripts/migrated-files.json`.

Run: `cd app && npx vitest run && npm run check:tokens && npx tsc --noEmit && npm run lint && npm run build`
Expected: all green. Confirm the lazy route chunk still exists in `dist/assets/` — check for a `ComparisonPage`-named chunk, never by reading source.

- [ ] **Step 8: Browser gate in Chromium**

Set up: `bash ~/.claude/skills/playwright-chromium/scripts/ensure-playwright.sh`

Drive the real app with two entries seeded into `sessionStorage` under `spv-calculator-comparisons` before navigation, then capture at 390 and 1440, light and dark:
- verdict, hero deltas and area projection (type `100` into the area field)
- indicator rows: exactly one tinted side per row, the arrow pointing the right way on a cost row (down) and a plants row (up)
- the report
- the disclosure closed, then opened, with both cards visible
- the calculator screen (`/`) after a calculation, confirming the newly formatted counts read as `40,4` and not `40.4000001`

Run it through `bash ~/.claude/skills/playwright-chromium/scripts/run-with-server.sh "npm run dev -- --port 5173 --strictPort" 5173 <script>.cjs` — a dev server started in a separate call will be dead by the time the script runs. Read each PNG and judge it; measure anything that looks tight (`scrollWidth` vs `clientWidth`) rather than eyeballing it.

- [ ] **Step 9: Record the phase in `docs/STATUS.md`**

Add a "## Landed: P6, comparison rework" section: the two-item cap and where the rejection surfaces, the precision change and its three formatting call sites, the m²-basis rule and when linear rows appear, the verdict-first layout with the collapsed details, the area projection and break-even price, the deliberate omission of the `md` `Table` variant, and the accepted `US$`-without-conversion risk in `en`/`es`. Strike through any P6 line in "Still owed" that this closes.

- [ ] **Step 10: Commit**

```bash
git add app/src/features/calculator/components/ComparisonPage.tsx \
        app/src/features/calculator/components/ComparisonPage.test.tsx \
        app/src/features/calculator/components/ComparisonReport.tsx \
        app/src/features/calculator/components/ComparisonDetails.tsx \
        app/src/features/calculator/components/index.ts \
        app/scripts/migrated-files.json \
        app/src/i18n/translations/pt.ts \
        app/src/i18n/translations/en.ts \
        app/src/i18n/translations/es.ts \
        docs/STATUS.md
git commit -m "feat(app): rebuild /comparison as a verdict, not a list of cards

The screen now reads answer, support, then evidence: subject chips, the
verdict with its area projection, the indicator rows, the generated report,
and the two calculation cards behind a Collapsible that starts closed. A
single entry keeps the disclosure open and asks for a second; zero entries
keeps the empty state. Verified in Chromium at 390 and 1440, light and dark."
```

---

## Notes for the executor

- `ComparisonEntry` snapshots are frozen: `form` and `result` are whatever was true when the entry was added. Never assume a field exists — `rawOf()` in Task 3 is the one place that guards it, and everything downstream reads `NaN` as "no winner".
- Two components render arrows and percentages (`ComparisonDashboard`, `ComparisonVerdict`). They deliberately do not share a sub-component: the dashboard's is a cell inside a two-up row, the verdict's is an inline chip. Extracting one would couple two layouts that change for different reasons.
- If `Collapsible` turns out to render its content eagerly in this Chakra version, Task 9's first test fails on `queryByText('Padrão: Podium')` being non-null. That is real information, not a broken test — mount the cards conditionally on the open state instead of loosening the assertion.
