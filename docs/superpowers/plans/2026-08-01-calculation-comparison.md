# Calculation Comparison + Calculator UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a customer accumulate several SPV calculations and compare them on a dedicated tab, plus three small calculator-UX fixes that touch the same components.

**Architecture:** Entirely client-side in `app/` — no API change, no migration. Comparison entries are snapshots (form + result + resolved display names) held in `useSpvCalculator`'s state and mirrored to `sessionStorage`, the same durability tier the form and result already use. The comparison list gets its own route and nav item, bringing `app/`'s nav to four items, all of which fit the mobile bottom nav.

**Tech Stack:** React 19 + TypeScript + Chakra 3 + react-router-dom + vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-08-01-calculation-comparison-design.md`

## Global Constraints

- `app/` only. `admin/` is not touched by this plan — its header profile link and 5-item mobile nav cap stay exactly as they are.
- No API change, no `DB_VERSION` bump, no new IndexedDB object store. Comparison state lives in `sessionStorage` only.
- Frontend feature modules are imported through their barrel `index.ts` only.
- Portuguese-first for user-facing strings; every new key must be added to all three of `app/src/i18n/translations/{pt,en,es}.ts`.
- Verification (mirrors CI): `cd app && npm test && npx tsc -b --noEmit && npm run lint`; run `npm run build` before the final commit of the plan.
- Never commit unless the plan step says to, and never push.

---

## File Structure

**Tasks 1-3 (independent UX fixes, no shared state):**
- Modify: `app/src/features/calculator/components/NumericField.tsx` — select-all on focus.
- Modify: `app/src/features/calculator/components/GeneratePDFDialog.tsx`, `app/src/features/calculator/components/SPVResult.tsx`, `app/src/features/calculator/components/SPVCalculator.tsx` — clear the SPV form after a successful PDF share/download.
- Modify: `app/src/constants/navigation.ts`, `app/src/components/layout/MobileNav.tsx`, `app/src/components/layout/Header.tsx` — profile back in the mobile nav.

**Tasks 4-6 (the comparison feature):**
- Create: `app/src/features/calculator/types/comparison.ts` — the `ComparisonEntry` type.
- Modify: `app/src/features/calculator/hooks/useSpvCalculator.ts` — comparison list state + sessionStorage persistence + add/remove/clear actions.
- Create: `app/src/features/calculator/components/ComparisonPage.tsx` — the route component.
- Create: `app/src/features/calculator/components/ComparisonCard.tsx` — one entry's card.
- Modify: `app/src/features/calculator/index.ts` — barrel exports.
- Modify: `app/src/App.tsx` — the `/comparison` route.
- Modify: `app/src/constants/navigation.ts` — the comparison nav item.
- Modify: `app/src/i18n/translations/{pt,en,es}.ts` — new copy.

Tasks 1-3 are ordered first deliberately: each is a few lines, independently revertable, and carries no shared state with the comparison work.

---

### Task 1: Select-all on focus for numeric inputs

**Files:**
- Modify: `app/src/features/calculator/components/NumericField.tsx:70`
- Test: `app/src/features/calculator/components/NumericField.test.tsx` (create)

**Interfaces:**
- Consumes: nothing.
- Produces: no signature change — `NumericField`'s props are untouched. Behavior only.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/calculator/components/NumericField.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NumericField } from './NumericField'
import { TestProviders } from '@/test/TestProviders'

describe('NumericField', () => {
  it('selects the whole current value when focused, so typing replaces it', async () => {
    const user = userEvent.setup()
    render(
      <TestProviders>
        <NumericField
          testId="qty"
          label="Quantidade"
          placeholder="Digite o valor"
          value="123"
          onChange={() => {}}
        />
      </TestProviders>,
    )

    const input = screen.getByTestId('qty') as HTMLInputElement
    await user.click(input)

    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(3)
  })
})
```

If `app/src/test/TestProviders.tsx` does not exist, check how a neighbouring test (e.g. `app/src/features/calculator/components/SPVCalculator.test.tsx`) wraps components in providers and mirror that wrapper here instead of importing `TestProviders`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npm test -- NumericField`
Expected: FAIL — `selectionEnd` is `3`'s caret position (`3`) but `selectionStart` is also `3`, not `0`, because nothing selects the text today.

- [ ] **Step 3: Implement select-on-focus**

In `NumericField.tsx`, the `Input`'s `onFocus` currently reads:

```tsx
                    onFocus={(e) => focusAndScrollIntoView(e.currentTarget)}
```

Change it to also select the existing value:

```tsx
                    onFocus={(e) => {
                        e.currentTarget.select()
                        focusAndScrollIntoView(e.currentTarget)
                    }}
```

`focusAndScrollIntoView` calls `.focus()` and defers a `scrollIntoView` by 300ms; calling `.select()` first keeps the selection from being clobbered by the refocus.

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npm test -- NumericField`
Expected: PASS.

- [ ] **Step 5: Run the full app suite**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint`
Expected: all pass — no existing test asserts caret position, so nothing should regress.

- [ ] **Step 6: Commit**

```bash
git add app/src/features/calculator/components/NumericField.tsx app/src/features/calculator/components/NumericField.test.tsx
git commit -m "feat(app): select numeric input contents on focus"
```

---

### Task 2: Clear the calculator form after a successful PDF

**Files:**
- Modify: `app/src/features/calculator/components/GeneratePDFDialog.tsx:33-39` (props), `:181-185` (`resetForm`)
- Modify: `app/src/features/calculator/components/SPVResult.tsx:19-24` (props), `:118-123` (dialog usage)
- Modify: `app/src/features/calculator/components/SPVCalculator.tsx` (where `SPVResult` is rendered)
- Test: `app/src/features/calculator/components/GeneratePDFDialog.test.tsx`

**Interfaces:**
- Consumes: `useSPVCalculator()`'s existing `setForm`/`setResult` (already returned).
- Produces: a new optional prop `onPdfDelivered?: () => void` on both `GeneratePdfDialog` and `SPVResult`. Task 4 does not depend on it.

**Important context for the implementer:** `resetForm()` in `GeneratePDFDialog.tsx:181` is misleadingly named — it clears only the *client data* (`clientName`/`farmName`) and closes the dialog. It does **not** touch the SPV calculator form. Also, the PDF isn't "delivered" in `handleGenerate` (which only builds a preview); delivery happens in `handleShare` (~line 305) and `handleDownload` (~line 340), each of which already calls `resetForm()` on its success path. Those two success paths are the hook points.

- [ ] **Step 1: Write the failing test**

Add to `app/src/features/calculator/components/GeneratePDFDialog.test.tsx`:

```tsx
it('calls onPdfDelivered after a successful download, and not on a failure', async () => {
    const onPdfDelivered = vi.fn()
    // Render the dialog the same way the existing tests in this file do,
    // passing onPdfDelivered through; follow openGeneratePdfDialogForBrsCultivar's
    // existing setup helper at line ~166 for the surrounding harness.
    // 1. Generate the preview, then click Download.
    // 2. Assert onPdfDelivered was called once.
    expect(onPdfDelivered).toHaveBeenCalledTimes(1)
})
```

Fill in the render/click steps by copying the harness the neighbouring tests in this file already use — do not invent a new one.

Then add the negative case:

```tsx
it('does not call onPdfDelivered when download throws', async () => {
    const onPdfDelivered = vi.fn()
    // Same harness, but make the download path throw (the file already mocks
    // the pdf module for its "getDocument rejects" test — reuse that approach).
    expect(onPdfDelivered).not.toHaveBeenCalled()
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd app && npm test -- GeneratePDFDialog`
Expected: FAIL — `onPdfDelivered` is not a prop yet, so it is never called.

- [ ] **Step 3: Add the prop and call it on the two success paths**

In `GeneratePDFDialog.tsx`, extend the props interface:

```tsx
interface ClientPdfDialogProps {
    spvResult: Result | null;
    spvFormState: FormState | null;
    spvAreaResult?: AreaResult | null;
    standards: StandardWithPms[];
    disabled?: boolean;
    /** Called only after the PDF actually reaches the user (share or download succeeded). */
    onPdfDelivered?: () => void;
}
```

and the destructure:

```tsx
export function GeneratePdfDialog({
    spvResult,
    spvFormState,
    spvAreaResult = null,
    standards,
    disabled = false,
    onPdfDelivered,
}: ClientPdfDialogProps) {
```

In `handleShare`, immediately after the existing `resetForm();` on the success path, add:

```tsx
            onPdfDelivered?.();
```

Do the same in `handleDownload`, again only on the success path — inside the `try`, after `resetForm()`, never in the `catch` or `finally`.

- [ ] **Step 4: Thread the callback through `SPVResult`**

In `SPVResult.tsx`, add to `SPVResultDisplayProps`:

```tsx
    onPdfDelivered?: () => void;
```

destructure it in the component signature, and pass it down:

```tsx
                            <GeneratePdfDialog
                                spvResult={result}
                                spvFormState={formState}
                                spvAreaResult={currentAreaResult}
                                standards={standards}
                                onPdfDelivered={onPdfDelivered}
                            />
```

- [ ] **Step 5: Clear the form at the top level**

In `SPVCalculator.tsx`, where `SPVResult` is rendered, pass a handler that resets both the form and the result. `useSPVCalculator()` already returns `setForm` and `setResult`; the empty form shape lives in `useSpvCalculator.ts` as `emptyForm`.

Export it from the hook module so the component can use it rather than duplicating the literal — in `useSpvCalculator.ts` change:

```ts
const emptyForm: FormState = {
```
to
```ts
export const emptyForm: FormState = {
```

and export it through the feature barrel (`app/src/features/calculator/index.ts`) alongside the hook. Then in `SPVCalculator.tsx`:

```tsx
                            onPdfDelivered={() => {
                                setForm(emptyForm)
                                setResult(null)
                            }}
```

The existing `useEffect`s in `useSpvCalculator.ts` already mirror `form` and `result` into `sessionStorage` on every change, so clearing state clears the persisted copies too — no manual `sessionStorage.removeItem` needed.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd app && npm test -- GeneratePDFDialog`
Expected: PASS, both the positive and negative case.

- [ ] **Step 7: Run the full app suite**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint`
Expected: all pass.

- [ ] **Step 8: Commit**

```bash
git add app/src/features/calculator
git commit -m "feat(app): clear the calculator form after a PDF is delivered"
```

---

### Task 3: Put the profile item back in `app/`'s mobile nav

**Files:**
- Modify: `app/src/components/layout/MobileNav.tsx:5`
- Modify: `app/src/components/layout/Header.tsx:9,83-103,154`
- Test: `app/src/components/layout/MobileNav.test.tsx` (create if absent)

**Interfaces:**
- Consumes: `NAV_ITEMS` from `app/src/constants/navigation.ts`.
- Produces: nothing new. Task 5 adds a fourth entry to `NAV_ITEMS`, which this task's `MobileNav` will render automatically.

- [ ] **Step 1: Write the failing test**

Create `app/src/components/layout/MobileNav.test.tsx` (mirror the provider/router wrapper used by `app/src/components/layout/Footer.test.tsx`, which already tests a layout component):

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { MobileNav } from './MobileNav'
import { NAV_ITEMS } from '@/constants/navigation'

describe('MobileNav', () => {
  it('renders a link for every nav item, including profile', () => {
    render(
      <MemoryRouter>
        <MobileNav />
      </MemoryRouter>,
    )

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(NAV_ITEMS.length)
    expect(links.map((l) => l.getAttribute('href'))).toContain('/profile')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npm test -- MobileNav`
Expected: FAIL — `MOBILE_NAV_ITEMS` filters `/profile` out, so the link count is one short and `/profile` is missing.

- [ ] **Step 3: Render every nav item in the mobile nav**

In `MobileNav.tsx`, delete the filter line:

```tsx
const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.path !== '/profile');
```

and change the map to iterate `NAV_ITEMS` directly:

```tsx
            {NAV_ITEMS.map((item) => {
```

- [ ] **Step 4: Remove the header's profile link**

In `Header.tsx`, delete the `ProfileLink` component (lines ~83-103), its usage inside the trailing `HStack` (line ~154), and the now-unused `PROFILE_NAV_ITEM` constant (line 9). Remove any import left unused by that deletion (`useLocation` may still be used elsewhere in the file — check before removing it).

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd app && npm test -- MobileNav`
Expected: PASS.

- [ ] **Step 6: Run the full app suite**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint`
Expected: all pass. `npm run lint` is the check that catches a now-unused import left behind by Step 4.

- [ ] **Step 7: Commit**

```bash
git add app/src/components/layout app/src/components/layout/MobileNav.test.tsx
git commit -m "fix(app): move the profile link back into the mobile nav"
```

---

### Task 4: Comparison entry type and hook state

**Files:**
- Create: `app/src/features/calculator/types/comparison.ts`
- Modify: `app/src/features/calculator/hooks/useSpvCalculator.ts`
- Modify: `app/src/features/calculator/index.ts`
- Test: `app/src/features/calculator/hooks/useSpvCalculator.test.ts` (create)

**Interfaces:**
- Consumes: `FormState` and `Result` from `app/src/features/calculator/types/spvCalculator.ts`; `StandardWithPms` from `@/features/standards`.
- Produces:
  - `interface ComparisonEntry { id: string; addedAt: number; cultivarName: string; standardName: string; form: FormState; result: Result }`
  - `useSPVCalculator()` gains: `comparisons: ComparisonEntry[]`, `addToComparison: () => void`, `removeComparison: (id: string) => void`, `clearComparisons: () => void`, `clearForm: () => void`.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/calculator/hooks/useSpvCalculator.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSPVCalculator } from './useSpvCalculator'

// useSPVCalculator calls useCultivars() and useStandards(), which fetch and
// touch IndexedDB — stub both so this test covers only comparison bookkeeping.
vi.mock('@/features/cultivars', () => ({
  useCultivars: () => ({ cultivars: [{ id: 'c1', name: 'Marandu', is_brs: false }], cultivarOptions: [] }),
}))
vi.mock('@/features/standards', () => ({
  useStandards: () => ({ standards: [{ id: 's1', name: 'Podium', pms: { c1: 8 } }], isLoading: false, error: null, refetch: () => {} }),
}))

describe('useSPVCalculator comparisons', () => {
  beforeEach(() => sessionStorage.clear())

  it('starts with no comparisons', () => {
    const { result } = renderHook(() => useSPVCalculator())
    expect(result.current.comparisons).toEqual([])
  })

  it('addToComparison snapshots the current result and keeps the form intact', () => {
    const { result } = renderHook(() => useSPVCalculator())

    act(() => {
      result.current.setForm({
        ...result.current.form,
        cultivarName: 'Marandu',
        cultivarStandard: 's1',
        plantationMethod: 'throw',
        purityPoint: '99',
        viability: '90',
        germination: '80',
        weightPerHectare: '10',
        pricePerKg: '30',
      })
    })
    act(() => { result.current.calculate() })
    act(() => { result.current.addToComparison() })

    expect(result.current.comparisons).toHaveLength(1)
    expect(result.current.comparisons[0].cultivarName).toBe('Marandu')
    expect(result.current.comparisons[0].standardName).toBe('Podium')
    // The form survives so the user can tweak one field and add again.
    expect(result.current.form.cultivarName).toBe('Marandu')
    // The result is cleared, forcing a fresh Calculate before adding again.
    expect(result.current.result).toBeNull()
  })

  it('removeComparison removes only the targeted entry', () => {
    const { result } = renderHook(() => useSPVCalculator())
    // add two entries via the same sequence as above, with a changed price
    // between them, then:
    const firstId = result.current.comparisons[0].id
    act(() => { result.current.removeComparison(firstId) })
    expect(result.current.comparisons.map((c) => c.id)).not.toContain(firstId)
  })

  it('persists comparisons to sessionStorage', () => {
    const { result } = renderHook(() => useSPVCalculator())
    // add one entry, then:
    expect(JSON.parse(sessionStorage.getItem('spv-calculator-comparisons')!)).toHaveLength(1)
  })

  it('clearForm empties the form without touching comparisons', () => {
    const { result } = renderHook(() => useSPVCalculator())
    // add one entry, then:
    act(() => { result.current.clearForm() })
    expect(result.current.form.cultivarName).toBe('')
    expect(result.current.comparisons).toHaveLength(1)
  })
})
```

Fill in the repeated "add an entry" sequences by extracting a local helper in the test file — do not leave them as comments.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd app && npm test -- useSpvCalculator`
Expected: FAIL — `comparisons`, `addToComparison`, `removeComparison`, and `clearForm` are not returned by the hook.

- [ ] **Step 3: Define the entry type**

Create `app/src/features/calculator/types/comparison.ts`:

```ts
import type { FormState, Result } from './spvCalculator';

// A finished calculation, frozen at the moment it was added. Names are
// resolved and stored rather than looked up on render because the cultivar
// and standard lists can change under the user via SSE, and a comparison
// must keep showing what was actually calculated.
export interface ComparisonEntry {
  id: string;
  addedAt: number;
  cultivarName: string;
  standardName: string;
  form: FormState;
  result: Result;
}
```

Export it from `app/src/features/calculator/index.ts` alongside the other types.

- [ ] **Step 4: Add the state, persistence, and actions to the hook**

In `useSpvCalculator.ts`, add the storage key next to the two existing ones:

```ts
const COMPARISONS_STORAGE_KEY = 'spv-calculator-comparisons';
```

`readFromStorage` currently spreads the parsed value over the fallback (`{ ...fallback, ...JSON.parse(raw) }`), which is correct for objects but wrong for an array. Add a sibling reader rather than changing the existing one:

```ts
function readArrayFromStorage<T>(key: string): T[] {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}
```

Inside the hook, add the state and its persistence effect (mirroring the two that already exist):

```ts
  const [comparisons, setComparisons] = useState<ComparisonEntry[]>(
    () => readArrayFromStorage<ComparisonEntry>(COMPARISONS_STORAGE_KEY),
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(COMPARISONS_STORAGE_KEY, JSON.stringify(comparisons));
    } catch (e) {
      console.warn('Could not persist calculator comparisons to sessionStorage:', e);
    }
  }, [comparisons]);
```

Then the actions:

```ts
  const addToComparison = () => {
    if (!result) return;
    const standard = standards.find((s) => s.id === form.cultivarStandard);
    setComparisons((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        addedAt: Date.now(),
        cultivarName: form.cultivarName,
        standardName: standard?.name ?? '',
        form,
        result,
      },
    ]);
    // Same effect as editing any field: the user must Calculate again before
    // adding, which stops an identical entry being added twice by accident.
    setResult(null);
  };

  const removeComparison = (id: string) => {
    setComparisons((prev) => prev.filter((entry) => entry.id !== id));
  };

  const clearComparisons = () => setComparisons([]);

  const clearForm = () => {
    setForm(emptyForm);
    setResult(null);
  };
```

Add all five to the hook's return object. `emptyForm` is already exported from this module by Task 2 Step 5; if Task 2 has not run yet, add the `export` keyword here instead.

For the `standardName` when the user picked the literal "Other" option (`form.cultivarStandard === 'other'`), `standards.find` returns `undefined` and the name falls back to `''`. The card (Task 5) renders the translated "Outro" label in that case rather than an empty string.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `cd app && npm test -- useSpvCalculator`
Expected: PASS, all five cases.

- [ ] **Step 6: Run the full app suite**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint`
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add app/src/features/calculator
git commit -m "feat(app): track a comparison list of calculations in the calculator hook"
```

---

### Task 5: Comparison page, card, route, and nav item

**Files:**
- Create: `app/src/features/calculator/components/ComparisonCard.tsx`
- Create: `app/src/features/calculator/components/ComparisonPage.tsx`
- Create: `app/src/features/calculator/components/ComparisonPage.test.tsx`
- Modify: `app/src/features/calculator/index.ts`
- Modify: `app/src/App.tsx:28-35`
- Modify: `app/src/constants/navigation.ts`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`

**Interfaces:**
- Consumes: `ComparisonEntry`, `useSPVCalculator()`'s `comparisons`/`removeComparison`/`clearComparisons` from Task 4.
- Produces: `ComparisonPage` (default route component for `/comparison`), `ComparisonCard`.

- [ ] **Step 1: Add the copy to all three locale files**

In `app/src/i18n/translations/pt.ts`, add a `comparison` block after the `calculator` block:

```ts
  comparison: {
    navLabel: 'Comparação',
    title: 'Comparação de cálculos',
    empty: 'Nenhum cálculo adicionado ainda. Faça um cálculo e toque em "Adicionar à comparação".',
    addButton: 'Adicionar à comparação',
    addedToast: 'Cálculo adicionado à comparação',
    removeLabel: 'Remover cálculo',
    clearAll: 'Limpar comparação',
    clearForm: 'Limpar formulário',
    standardLabel: 'Padrão',
  },
```

Add the same keys to `en.ts`:

```ts
  comparison: {
    navLabel: 'Comparison',
    title: 'Calculation comparison',
    empty: 'No calculations added yet. Run a calculation and tap "Add to comparison".',
    addButton: 'Add to comparison',
    addedToast: 'Calculation added to the comparison',
    removeLabel: 'Remove calculation',
    clearAll: 'Clear comparison',
    clearForm: 'Clear form',
    standardLabel: 'Standard',
  },
```

and `es.ts`:

```ts
  comparison: {
    navLabel: 'Comparación',
    title: 'Comparación de cálculos',
    empty: 'Aún no hay cálculos agregados. Realiza un cálculo y toca "Agregar a la comparación".',
    addButton: 'Agregar a la comparación',
    addedToast: 'Cálculo agregado a la comparación',
    removeLabel: 'Eliminar cálculo',
    clearAll: 'Limpiar comparación',
    clearForm: 'Limpiar formulario',
    standardLabel: 'Estándar',
  },
```

- [ ] **Step 2: Write the failing page test**

Create `app/src/features/calculator/components/ComparisonPage.test.tsx`. Mock `useSPVCalculator` so the page renders against fixed data (follow how `CultivarList.test.tsx` mocks its data hook):

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ComparisonPage } from './ComparisonPage'

const removeComparison = vi.fn()

vi.mock('@/features/calculator', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/calculator')>()),
  useSPVCalculator: () => ({
    comparisons: [
      {
        id: 'a',
        addedAt: 1,
        cultivarName: 'Marandu',
        standardName: 'Podium',
        form: { pricePerKg: '30', weightPerHectare: '10' },
        result: { pureAndViableSeedsPerM2: '120', investmentPerHectare: '300', pms: '8' },
      },
    ],
    removeComparison,
    clearComparisons: vi.fn(),
  }),
}))

describe('ComparisonPage', () => {
  it('renders one card per entry', () => {
    render(<ComparisonPage />)
    expect(screen.getByText('Marandu')).toBeInTheDocument()
    expect(screen.getByText('Podium')).toBeInTheDocument()
  })

  it('removes the targeted entry', async () => {
    const user = userEvent.setup()
    render(<ComparisonPage />)
    await user.click(screen.getByRole('button', { name: /remover/i }))
    expect(removeComparison).toHaveBeenCalledWith('a')
  })
})
```

Add a third case rendering an empty `comparisons` array and asserting the empty-state copy appears. Wrap renders in whatever provider wrapper the neighbouring component tests use (the language provider is required for `t()`).

- [ ] **Step 3: Run the test to verify it fails**

Run: `cd app && npm test -- ComparisonPage`
Expected: FAIL — the module does not exist.

- [ ] **Step 4: Write `ComparisonCard`**

Create `app/src/features/calculator/components/ComparisonCard.tsx`:

```tsx
import { Card, CloseButton, HStack, Stack, Text } from '@chakra-ui/react'
import { formatCurrency } from '@/utils/formatting'
import { useLanguage } from '@/i18n'
import type { ComparisonEntry } from '@/features/calculator'

interface ComparisonCardProps {
    entry: ComparisonEntry;
    onRemove: (id: string) => void;
}

export function ComparisonCard({ entry, onRemove }: ComparisonCardProps) {
    const { t, language } = useLanguage()
    const isThrow = entry.form.plantationMethod === 'throw'
    const unit = isThrow ? t('calculator.unitM2') : t('calculator.unitLinearM')
    const seedsPerUnit = isThrow
        ? entry.result.pureAndViableSeedsPerM2
        : entry.result.pureAndViableSeedsPerLinearM

    return (
        <Card.Root borderRadius="xl" overflow="hidden" bg="surface">
            <Card.Body p={4}>
                <HStack justify="space-between" align="start" mb={2}>
                    <Stack gap={0}>
                        <Text fontSize="sm" fontWeight="semibold" color="text" translate="no">
                            {entry.cultivarName}
                        </Text>
                        <Text fontSize="xs" color="muted">
                            {t('comparison.standardLabel')}: {entry.standardName || t('calculator.standardOther')}
                        </Text>
                    </Stack>
                    <CloseButton
                        size="sm"
                        aria-label={t('comparison.removeLabel')}
                        onClick={() => onRemove(entry.id)}
                    />
                </HStack>

                <Stack gap={1}>
                    <CardRow label={t('calculator.pmsLabel')} value={entry.result.pms} />
                    <CardRow
                        label={t('calculator.pureSeedsPerUnit', { unit })}
                        value={seedsPerUnit}
                    />
                    <CardRow
                        label={t('calculator.weightPerHectareLabel')}
                        value={entry.form.weightPerHectare}
                    />
                    <CardRow
                        label={t('calculator.totalInvestmentPerHa')}
                        value={formatCurrency(entry.result.investmentPerHectare, language)}
                    />
                </Stack>
            </Card.Body>
        </Card.Root>
    )
}

function CardRow({ label, value }: { label: string; value: string }) {
    return (
        <HStack justify="space-between" gap={4}>
            <Text fontSize="xs" color="muted">{label}</Text>
            <Text fontSize="xs" fontWeight="medium" color="text">{value}</Text>
        </HStack>
    )
}
```

`t(key, { unit })` is the interpolation form this codebase already uses — `SPVResult.tsx:66` calls `t('calculator.pureSeedsPerUnit', { unit })` exactly this way. `formatCurrency(value, language)` accepts a `string | number` and parses internally, so the raw `investmentPerHectare` string can be passed straight through.

- [ ] **Step 5: Write `ComparisonPage`**

Create `app/src/features/calculator/components/ComparisonPage.tsx`:

```tsx
import { Box, Button, Heading, HStack, SimpleGrid, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { ComparisonCard, useSPVCalculator } from '@/features/calculator'

export function ComparisonPage() {
    const { t } = useLanguage()
    const { comparisons, removeComparison, clearComparisons } = useSPVCalculator()

    if (comparisons.length === 0) {
        return (
            <Box maxW="560px" mx="auto" py={10} textAlign="center">
                <Text fontSize="sm" color="muted">{t('comparison.empty')}</Text>
            </Box>
        )
    }

    return (
        <Box>
            <HStack justify="space-between" align="center" mb={4}>
                <Heading size="md" color="text">{t('comparison.title')}</Heading>
                <Button size="xs" variant="outline" onClick={clearComparisons}>
                    {t('comparison.clearAll')}
                </Button>
            </HStack>

            <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap={4}>
                {comparisons.map((entry) => (
                    <ComparisonCard key={entry.id} entry={entry} onRemove={removeComparison} />
                ))}
            </SimpleGrid>
        </Box>
    )
}
```

Export both components from `app/src/features/calculator/index.ts`.

- [ ] **Step 6: Add the route and nav item**

In `app/src/App.tsx`, import `ComparisonPage` from `@/features/calculator` and add the route inside `Layout`'s `Routes`, before the catch-all:

```tsx
                      <Route path="/comparison" element={<ComparisonPage />} />
```

In `app/src/constants/navigation.ts`, import an icon and add the item between cultivars and profile so the nav order reads calculator, cultivars, comparison, profile:

```ts
import { LuCalculator, LuColumns3 } from 'react-icons/lu';
...
    { label: "Comparação", path: "/comparison", icon: LuColumns3 },
```

`NAV_ITEMS`' `label` values are hardcoded Portuguese today (`"Calcuradora"`, `"Cultivares"`, `"Perfil"` — note the existing typo in the first, leave it alone, it is out of scope). Match that existing pattern with `"Comparação"` rather than introducing a `t()` call in a constants module.

- [ ] **Step 7: Run the tests to verify they pass**

Run: `cd app && npm test -- ComparisonPage`
Expected: PASS, all three cases.

- [ ] **Step 8: Run the full app suite**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint`
Expected: all pass. The `MobileNav` test from Task 3 asserts a link per `NAV_ITEMS` entry, so it should now see four.

- [ ] **Step 9: Commit**

```bash
git add app/src
git commit -m "feat(app): add a calculation comparison tab"
```

---

### Task 6: Wire "Add to comparison" and "Clear form" into the calculator

**Files:**
- Modify: `app/src/features/calculator/components/SPVCalculator.tsx`
- Modify: `app/src/features/calculator/components/SPVResult.tsx`
- Test: `app/src/features/calculator/components/SPVCalculator.test.tsx`

**Interfaces:**
- Consumes: `addToComparison`, `clearForm` from Task 4's hook; `onPdfDelivered` wiring from Task 2.
- Produces: nothing later tasks depend on — this is the last task.

- [ ] **Step 1: Write the failing test**

Add to `app/src/features/calculator/components/SPVCalculator.test.tsx`, following the existing "calculates and displays SPV results for a filled-in form" test's setup for filling and calculating:

```tsx
it('adds the current result to the comparison and keeps the form filled', async () => {
    const user = userEvent.setup()
    // ...reuse this file's existing fill-and-calculate helper...
    await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

    // The form keeps its values so the user can tweak one and add again.
    expect(screen.getByDisplayValue('Marandu')).toBeInTheDocument()
    // The result panel is gone until the user calculates again.
    expect(screen.queryByText(/resultados da análise/i)).not.toBeInTheDocument()
})

it('clears every field when Clear form is pressed', async () => {
    const user = userEvent.setup()
    // ...fill the form...
    await user.click(screen.getByRole('button', { name: /limpar formulário/i }))
    expect(screen.queryByDisplayValue('Marandu')).not.toBeInTheDocument()
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd app && npm test -- SPVCalculator`
Expected: FAIL — neither button exists.

- [ ] **Step 3: Add the "Add to comparison" button**

In `SPVResult.tsx`, add `onAddToComparison: () => void` to `SPVResultDisplayProps`, destructure it, and render a button in the same `Box` that holds `GeneratePdfDialog` (line ~117), above the dialog trigger:

```tsx
                        <Button
                            width="100%"
                            size="sm"
                            variant="outline"
                            mb={2}
                            onClick={onAddToComparison}
                        >
                            {t('comparison.addButton')}
                        </Button>
```

Import `Button` from `@chakra-ui/react` in that file.

- [ ] **Step 4: Add the "Clear form" button**

In `SPVCalculator.tsx`, inside the form's `Stack`, directly after the existing Calculate button, add:

```tsx
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                color="muted"
                                onClick={clearForm}
                            >
                                {t('comparison.clearForm')}
                            </Button>
```

`type="button"` matters — without it, the button submits the enclosing form and triggers a calculation instead of clearing.

- [ ] **Step 5: Wire both to the hook**

In `SPVCalculator.tsx`, pull `addToComparison` and `clearForm` from `useSPVCalculator()` alongside the values it already destructures, and pass `onAddToComparison={addToComparison}` to `SPVResult`.

Show a confirmation toast on add, matching how `handleCalculate` already uses `toaster`:

```tsx
    const handleAddToComparison = () => {
        addToComparison()
        toaster.create({
            title: t('comparison.addedToast'),
            type: 'success',
            duration: 2000,
            closable: true,
        })
    }
```

and pass `handleAddToComparison` rather than `addToComparison` directly.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd app && npm test -- SPVCalculator`
Expected: PASS.

- [ ] **Step 7: Run the full verification**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all pass, including the production build.

- [ ] **Step 8: Commit**

```bash
git add app/src/features/calculator
git commit -m "feat(app): add comparison and clear-form actions to the calculator"
```
