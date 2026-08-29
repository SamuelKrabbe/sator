# P4 — Account surface Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace both apps' scattered header chrome with one account surface per app, built to the same shape, and give `admin/` a real Material 3 top app bar with the space that frees up.

**Architecture:** A presentational `AccountPanel` (identity block, rows that push to radio panes, separated sign-out, muted legal footer) is rendered by an `AccountSurface` that owns presentation and the URL: bottom `Drawer` below `md`, anchored popover at `md`+. The open state and the active pane live in a search param, so the Android back button steps pane → root → closed. `app/` deletes its profile page; `admin/` keeps its 743-line one behind a row and gains `usePageHeader` + `<PageActions>` for header titles and actions.

**Tech Stack:** React 19, TypeScript, Vite, Chakra UI 3, react-router-dom, next-themes, vitest + Testing Library (jsdom), Lucide icons via `react-icons/lu`.

**Spec:** `docs/superpowers/specs/2026-08-07-navigation-p4-account-menu-design.md`. Read it before Task 1.

## Global Constraints

- **Two independent copies.** `app/` and `admin/` share no package. Every component in this plan is written twice, once per app. Conventions parallel, code independent. Never import across app boundaries.
- **i18n, Portuguese-first.** Every new string needs a key in all three of `src/i18n/translations/{pt,en,es}.ts` **in the app being changed**. A key missing from one locale is a type error via `DictKey`.
- **Comments explain *why*, never *what*.** Short, only where non-obvious. Do not annotate obvious code.
- **Never commit to `main`. Never push.** Work on `development`. Commit per task.
- **`VERSION` is untouched.** Nothing in P4 is breaking.
- **No backward compatibility.** Sator has never been deployed. Delete removed routes outright; do not add redirects or tombstones.
- **The barrel rule:** anything behind `lazy()` or dynamic `import()` must be imported by path and must NOT be re-exported from its feature barrel. Nothing in P4 is lazy, so P4's new components are exported through barrels normally.
- **Verification per app, mirroring CI:** `cd <app|admin> && npm test && npx tsc -b --noEmit && npm run lint && npm run build`. Consult the `run-sator` skill before launching anything.
- **Breakpoint selection is done in JS, not CSS**, using `useBreakpointValue(..., { ssr: false })` — see `app/src/components/layout/Navigation.tsx:27` for the reasoning, which applies identically here.
- **URL contract:** `?account=root`, `?account=theme`, `?account=language`. Explicit `root` rather than a valueless `?account`, because `URLSearchParams` serializes a valueless key as `account=` and round-trips badly. This refines the spec's §3.3 shorthand.

---

## File Structure

### `app/`

| File | Responsibility |
|---|---|
| `src/components/ui/use-color-mode.ts` (modify) | gains `useThemePreference` — the tri-state `light`/`dark`/`system` preference, distinct from the resolved mode |
| `src/features/auth/components/AccountPanel.tsx` (create) | presentational panel: identity, rows, panes. No URL, no presentation. |
| `src/features/auth/components/AccountPanel.test.tsx` (create) | panel behaviour |
| `src/components/layout/AccountSurface.tsx` (create) | owns the URL param and picks drawer vs popover |
| `src/components/layout/AccountSurface.test.tsx` (create) | URL contract |
| `src/components/layout/Header.tsx` (modify) | three controls out, one avatar trigger in |
| `src/features/feedback/components/FeedbackDialog.tsx` (modify) | becomes fully controlled, loses its own trigger |
| `src/features/auth/components/ProfilePage.tsx` (delete) | content moved into `AccountPanel` |
| `src/App.tsx` (modify) | `/profile` route deleted |
| `src/constants/navigation.ts` (modify) | four items → three |
| `src/i18n/translations/{pt,en,es}.ts` (modify) | new `account` section; `nav.profile` removed |

### `admin/`

| File | Responsibility |
|---|---|
| `src/components/ui/use-color-mode.ts` (modify) | same `useThemePreference` |
| `src/features/auth/components/AccountPanel.tsx` (create) | same shape, user identity, `Perfil ›` row, no Suporte row |
| `src/features/auth/components/AccountPanel.test.tsx` (create) | panel behaviour |
| `src/components/layout/AccountSurface.tsx` (create) | same URL contract, anchors to the sidebar footer at `md`+ |
| `src/components/layout/AccountSurface.test.tsx` (create) | URL contract |
| `src/components/layout/PageHeaderContext.tsx` (create) | `usePageHeader(titleKey)` + `<PageActions>` portal + provider |
| `src/components/layout/PageHeaderContext.test.tsx` (create) | title and actions plumbing |
| `src/components/layout/Header.tsx` (modify) | theme + language out; title slot centre, actions slot trailing |
| `src/components/layout/Sidebar.tsx` (modify) | footer row becomes the trigger; standalone sign-out button deleted |
| `src/features/auth/components/ProfilePage.tsx` (modify) | legal links removed; supplies its own title |
| `src/features/{partners,brands,standards,cultivars,users}/components/*` (modify) | stop rendering own headings, hand actions up |
| `src/i18n/translations/{pt,en,es}.ts` (modify) | new `account` section, six page titles |

**Ordering:** Tasks 1–7 are `app/` and land a complete, shippable account surface there. Tasks 8–12 are `admin/`. Task 13 is the browser pass that closes the phase. `app/` first because P3 just landed there and the shell is fresh in the code.

---

## Task 1: Tri-state theme preference (`app/`)

`useColorMode` returns the *resolved* mode and types it `"light" | "dark"`, so it cannot express or set `system`. The panel needs the raw preference.

**Files:**
- Modify: `app/src/components/ui/use-color-mode.ts`
- Test: `app/src/components/ui/use-color-mode.test.ts` (create)

**Interfaces:**
- Consumes: nothing.
- Produces: `type ThemePreference = "light" | "dark" | "system"`; `useThemePreference(): { themePreference: ThemePreference; setThemePreference: (p: ThemePreference) => void }`. Exported from `@/components/ui` via the existing barrel (`src/components/ui/index.ts` already re-exports `./use-color-mode`).

- [ ] **Step 1: Write the failing test**

Create `app/src/components/ui/use-color-mode.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useThemePreference } from './use-color-mode'

const setTheme = vi.fn()
let theme: string | undefined = 'system'

vi.mock('next-themes', () => ({
  useTheme: () => ({ theme, setTheme, resolvedTheme: 'light', forcedTheme: undefined }),
}))

describe('useThemePreference', () => {
  beforeEach(() => {
    setTheme.mockClear()
    theme = 'system'
  })

  it('reports the stored preference, not the resolved mode', () => {
    const { result } = renderHook(() => useThemePreference())
    expect(result.current.themePreference).toBe('system')
  })

  it('falls back to system when next-themes has not hydrated a value', () => {
    theme = undefined
    const { result } = renderHook(() => useThemePreference())
    expect(result.current.themePreference).toBe('system')
  })

  it('reports an explicit preference', () => {
    theme = 'dark'
    const { result } = renderHook(() => useThemePreference())
    expect(result.current.themePreference).toBe('dark')
  })

  it('writes the preference through to next-themes', () => {
    const { result } = renderHook(() => useThemePreference())
    act(() => result.current.setThemePreference('dark'))
    expect(setTheme).toHaveBeenCalledWith('dark')
  })
})
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `cd app && npx vitest run src/components/ui/use-color-mode.test.ts`
Expected: FAIL — `useThemePreference` is not exported.

- [ ] **Step 3: Implement**

Append to `app/src/components/ui/use-color-mode.ts`:

```ts
export type ThemePreference = "light" | "dark" | "system"

export interface UseThemePreferenceReturn {
  themePreference: ThemePreference
  setThemePreference: (preference: ThemePreference) => void
}

// Distinct from useColorMode, which resolves "system" down to light or dark
// and so cannot round-trip the user's actual choice.
export function useThemePreference(): UseThemePreferenceReturn {
  const { theme, setTheme } = useTheme()
  return {
    themePreference: (theme ?? "system") as ThemePreference,
    setThemePreference: setTheme,
  }
}
```

`useTheme` is already imported at the top of the file.

- [ ] **Step 4: Run the test and watch it pass**

Run: `cd app && npx vitest run src/components/ui/use-color-mode.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add app/src/components/ui/use-color-mode.ts app/src/components/ui/use-color-mode.test.ts
git commit -m "feat(app): expose the tri-state theme preference"
```

---

## Task 2: Account strings (`app/`)

**Files:**
- Modify: `app/src/i18n/translations/pt.ts`, `en.ts`, `es.ts`

**Interfaces:**
- Produces: an `account` section, so `DictKey` accepts `account.*`. Tasks 3–7 consume these keys.

- [ ] **Step 1: Add the `account` section to `pt.ts`**

Insert after the `header:` section (which ends at `pt.ts:14`):

```ts
  account: {
    trigger: 'Conta',
    title: 'Conta',
    back: 'Voltar',
    theme: 'Tema',
    themeLight: 'Claro',
    themeDark: 'Escuro',
    themeSystem: 'Sistema',
    language: 'Idioma',
    support: 'Suporte',
  },
```

- [ ] **Step 2: Add the same section to `en.ts`**

```ts
  account: {
    trigger: 'Account',
    title: 'Account',
    back: 'Back',
    theme: 'Theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    language: 'Language',
    support: 'Support',
  },
```

- [ ] **Step 3: Add the same section to `es.ts`**

```ts
  account: {
    trigger: 'Cuenta',
    title: 'Cuenta',
    back: 'Volver',
    theme: 'Tema',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    themeSystem: 'Sistema',
    language: 'Idioma',
    support: 'Soporte',
  },
```

- [ ] **Step 4: Typecheck**

Run: `cd app && npx tsc -b --noEmit`
Expected: clean. `pt` is the shape `en` and `es` are checked against, so a key missing from one is an error here.

- [ ] **Step 5: Commit**

```bash
git add app/src/i18n/translations
git commit -m "feat(app): add account surface strings"
```

---

## Task 3: `AccountPanel` (`app/`)

The presentational panel. Knows nothing about drawers, popovers, or the URL.

**Files:**
- Create: `app/src/features/auth/components/AccountPanel.tsx`
- Create: `app/src/features/auth/components/AccountPanel.test.tsx`
- Modify: `app/src/features/auth/components/index.ts` (export it)

**Interfaces:**
- Consumes: `useThemePreference` (Task 1), `account.*` keys (Task 2), `useAuth()` → `{ brand, partner, handleLogout }` (`app/src/features/auth/context/AuthContext.ts`), `useImageURL(imageId)` → `{ url }` (`@/features/images`), `toaster` (`@/components/ui`), `useLanguage()` → `{ language, setLanguage, t }` (`@/i18n`).
- Produces:
  ```ts
  export type AccountPane = 'root' | 'theme' | 'language'
  export interface AccountPanelProps {
    pane: AccountPane
    onPaneChange: (pane: AccountPane) => void
    onClose: () => void
    onOpenSupport: () => void
  }
  export function AccountPanel(props: AccountPanelProps): JSX.Element
  ```
  Task 4 renders it; Task 5 supplies `onOpenSupport`.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/auth/components/AccountPanel.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { LanguageProvider } from '@/i18n'
import { AuthContext } from '@/features/auth/context/AuthContext'
import { AccountPanel } from './AccountPanel'

const handleLogout = vi.fn()
const setThemePreference = vi.fn()

vi.mock('@/components/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useThemePreference: () => ({ themePreference: 'system', setThemePreference }),
  toaster: { create: vi.fn() },
}))

vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))

const brand = { id: '1', name: 'Sementes Boa Vista', code: 'ABC123', partner_id: '9', logo_image_id: null }
const partner = { id: '9', name: 'Basso', logo_image_id: null }

function renderPanel(props: Partial<React.ComponentProps<typeof AccountPanel>> = {}) {
  return render(
    <ChakraProvider value={defaultSystem}>
      <MemoryRouter>
        <LanguageProvider>
          <AuthContext.Provider
            value={{
              brand: brand as never,
              partner: partner as never,
              isAuthenticated: true,
              isLoading: false,
              setBrand: vi.fn(),
              handleLogout,
            }}
          >
            <AccountPanel
              pane="root"
              onPaneChange={vi.fn()}
              onClose={vi.fn()}
              onOpenSupport={vi.fn()}
              {...props}
            />
          </AuthContext.Provider>
        </LanguageProvider>
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('AccountPanel', () => {
  beforeEach(() => {
    handleLogout.mockClear()
    setThemePreference.mockClear()
  })

  it('shows the brand identity', () => {
    renderPanel()
    expect(screen.getByText('Sementes Boa Vista')).toBeInTheDocument()
    expect(screen.getByText('ABC123')).toBeInTheDocument()
    expect(screen.getByText(/Basso/)).toBeInTheDocument()
  })

  it('shows the current theme preference on the theme row', () => {
    renderPanel()
    expect(screen.getByRole('button', { name: /Tema/ })).toHaveTextContent('Sistema')
  })

  it('pushes to the theme pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ onPaneChange })
    await userEvent.click(screen.getByRole('button', { name: /Tema/ }))
    expect(onPaneChange).toHaveBeenCalledWith('theme')
  })

  it('selects a theme and returns to the root pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ pane: 'theme', onPaneChange })
    await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }))
    expect(setThemePreference).toHaveBeenCalledWith('dark')
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('marks the active theme on the theme pane', () => {
    renderPanel({ pane: 'theme' })
    expect(screen.getByRole('radio', { name: 'Sistema' })).toHaveAttribute('aria-checked', 'true')
  })

  it('goes back from a detail pane', async () => {
    const onPaneChange = vi.fn()
    renderPanel({ pane: 'language', onPaneChange })
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(onPaneChange).toHaveBeenCalledWith('root')
  })

  it('signs out', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('button', { name: /Sair/ }))
    expect(handleLogout).toHaveBeenCalled()
  })

  it('opens support through the callback, not inline', async () => {
    const onOpenSupport = vi.fn()
    renderPanel({ onOpenSupport })
    await userEvent.click(screen.getByRole('button', { name: /Suporte/ }))
    expect(onOpenSupport).toHaveBeenCalled()
  })

  it('links to both legal documents', () => {
    renderPanel()
    expect(screen.getByRole('link', { name: /Privacidade|Política/ })).toHaveAttribute('href', '/legal/privacy')
    expect(screen.getByRole('link', { name: /Termos/ })).toHaveAttribute('href', '/legal/terms')
  })
})
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `cd app && npx vitest run src/features/auth/components/AccountPanel.test.tsx`
Expected: FAIL — cannot resolve `./AccountPanel`.

- [ ] **Step 3: Implement the panel**

Create `app/src/features/auth/components/AccountPanel.tsx`:

```tsx
import { useState } from 'react'
import { Box, Flex, HStack, Icon, Image, Separator, Text, VStack } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import {
  LuArrowLeft,
  LuCheck,
  LuChevronRight,
  LuCircleUser,
  LuCopy,
  LuLifeBuoy,
  LuLogOut,
} from 'react-icons/lu'
import { useAuth } from '@/features/auth/context/AuthContext'
import { useImageURL } from '@/features/images'
import { toaster, useThemePreference, type ThemePreference } from '@/components/ui'
import { useLanguage, type Language, type DictKey } from '@/i18n'

export type AccountPane = 'root' | 'theme' | 'language'

export interface AccountPanelProps {
  pane: AccountPane
  onPaneChange: (pane: AccountPane) => void
  onClose: () => void
  onOpenSupport: () => void
}

const THEME_OPTIONS: { value: ThemePreference; labelKey: DictKey }[] = [
  { value: 'light', labelKey: 'account.themeLight' },
  { value: 'dark', labelKey: 'account.themeDark' },
  { value: 'system', labelKey: 'account.themeSystem' },
]

const LANGUAGE_OPTIONS: { value: Language; label: string }[] = [
  { value: 'pt', label: 'Português' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
]

interface RowProps {
  label: string
  value?: string
  icon?: React.ElementType
  onClick: () => void
  tone?: 'default' | 'danger'
}

function Row({ label, value, icon, onClick, tone = 'default' }: RowProps) {
  const color = tone === 'danger' ? 'danger' : 'text'
  return (
    <Flex
      as="button"
      type="button"
      onClick={onClick}
      align="center"
      gap={3}
      w="full"
      minH="48px"
      px={4}
      textAlign="left"
      color={color}
      borderRadius="control"
      _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
    >
      {icon ? <Icon as={icon} boxSize="20px" color={tone === 'danger' ? 'danger' : 'muted'} flexShrink={0} /> : null}
      <Text textStyle="body" flex="1">
        {label}
      </Text>
      {value ? (
        <Text textStyle="bodySm" color="muted">
          {value}
        </Text>
      ) : null}
      {tone === 'default' ? <Icon as={LuChevronRight} boxSize="16px" color="muted" flexShrink={0} /> : null}
    </Flex>
  )
}

interface RadioPaneProps<T extends string> {
  title: string
  options: { value: T; label: string }[]
  active: T
  onSelect: (value: T) => void
  onBack: () => void
  backLabel: string
}

function RadioPane<T extends string>({ title, options, active, onSelect, onBack, backLabel }: RadioPaneProps<T>) {
  return (
    <Box>
      <HStack gap={2} px={2} py={2}>
        <Flex
          as="button"
          type="button"
          aria-label={backLabel}
          onClick={onBack}
          align="center"
          justify="center"
          boxSize="44px"
          borderRadius="full"
          color="muted"
          _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
        >
          <Icon as={LuArrowLeft} boxSize="20px" />
        </Flex>
        <Text textStyle="cardTitle">{title}</Text>
      </HStack>
      <Box role="radiogroup" aria-label={title} px={2} pb={2}>
        {options.map((option) => {
          const isActive = option.value === active
          return (
            <Flex
              key={option.value}
              as="button"
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => onSelect(option.value)}
              align="center"
              gap={3}
              w="full"
              minH="48px"
              px={4}
              borderRadius="control"
              color="text"
              _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
            >
              <Text textStyle="body" flex="1" textAlign="left">
                {option.label}
              </Text>
              {isActive ? <Icon as={LuCheck} boxSize="18px" color="primary" /> : null}
            </Flex>
          )
        })}
      </Box>
    </Box>
  )
}

function BrandIdentity() {
  const { brand, partner } = useAuth()
  const { t } = useLanguage()
  const { url: brandLogoUrl } = useImageURL(brand?.logo_image_id)
  const [copied, setCopied] = useState(false)

  const handleCopyCode = () => {
    if (!brand?.code) return
    navigator.clipboard.writeText(brand.code)
    setCopied(true)
    toaster.create({ title: t('auth.codeCopiedToast'), type: 'success', duration: 3000, closable: true })
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <VStack gap={1} px={4} pt={6} pb={4}>
      <Flex
        align="center"
        justify="center"
        boxSize="72px"
        borderRadius="2xl"
        bg="surfaceContainer"
        border="1px solid"
        borderColor="border"
        overflow="hidden"
        p={2}
      >
        {brandLogoUrl ? (
          <Image src={brandLogoUrl} alt={brand?.name ?? ''} maxW="100%" maxH="100%" objectFit="contain" />
        ) : (
          <Icon as={LuCircleUser} boxSize="32px" color="muted" />
        )}
      </Flex>
      <Text textStyle="cardTitle" textAlign="center">
        {brand?.name ?? t('auth.myBrand')}
      </Text>
      {partner ? (
        <Text textStyle="label" color="muted" textTransform="uppercase">
          {t('auth.authorizedPartner')}: {partner.name}
        </Text>
      ) : null}
      <Flex
        as="button"
        type="button"
        onClick={handleCopyCode}
        align="center"
        gap={2}
        mt={2}
        px={3}
        minH="44px"
        borderRadius="control"
        bg="surfaceContainer"
        _hover={{ bg: 'border', cursor: 'pointer' }}
      >
        <Text textStyle="body" fontFamily="mono">
          {brand?.code ?? '—'}
        </Text>
        <Icon as={copied ? LuCheck : LuCopy} boxSize="16px" color={copied ? 'primary' : 'muted'} />
      </Flex>
    </VStack>
  )
}

export function AccountPanel({ pane, onPaneChange, onClose, onOpenSupport }: AccountPanelProps) {
  const { t, language, setLanguage } = useLanguage()
  const { handleLogout } = useAuth()
  const { themePreference, setThemePreference } = useThemePreference()

  if (pane === 'theme') {
    return (
      <RadioPane
        title={t('account.theme')}
        backLabel={t('account.back')}
        onBack={() => onPaneChange('root')}
        active={themePreference}
        options={THEME_OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey) }))}
        onSelect={(value) => {
          setThemePreference(value)
          onPaneChange('root')
        }}
      />
    )
  }

  if (pane === 'language') {
    return (
      <RadioPane
        title={t('account.language')}
        backLabel={t('account.back')}
        onBack={() => onPaneChange('root')}
        active={language}
        options={LANGUAGE_OPTIONS}
        onSelect={(value) => {
          setLanguage(value)
          onPaneChange('root')
        }}
      />
    )
  }

  const activeThemeLabel = t(
    THEME_OPTIONS.find((option) => option.value === themePreference)?.labelKey ?? 'account.themeSystem',
  )
  const activeLanguageLabel = LANGUAGE_OPTIONS.find((option) => option.value === language)?.label ?? ''

  return (
    <Box>
      <BrandIdentity />
      <Separator borderColor="border" />
      <Box p={2}>
        <Row label={t('account.theme')} value={activeThemeLabel} onClick={() => onPaneChange('theme')} />
        <Row label={t('account.language')} value={activeLanguageLabel} onClick={() => onPaneChange('language')} />
      </Box>
      <Separator borderColor="border" />
      <Box p={2}>
        <Row label={t('account.support')} icon={LuLifeBuoy} onClick={onOpenSupport} />
      </Box>
      <Separator borderColor="border" />
      <Box p={2}>
        <Row label={t('auth.signOut')} icon={LuLogOut} tone="danger" onClick={handleLogout} />
      </Box>
      <Separator borderColor="border" />
      <HStack justify="center" gap={2} px={4} py={3}>
        <Text asChild textStyle="bodySm" color="muted">
          <RouterLink to="/legal/privacy" onClick={onClose}>
            {t('legal.privacyPolicy')}
          </RouterLink>
        </Text>
        <Text textStyle="bodySm" color="muted" aria-hidden="true">
          ·
        </Text>
        <Text asChild textStyle="bodySm" color="muted">
          <RouterLink to="/legal/terms" onClick={onClose}>
            {t('legal.termsOfUse')}
          </RouterLink>
        </Text>
      </HStack>
    </Box>
  )
}
```

- [ ] **Step 4: Export it from the components barrel**

Add to `app/src/features/auth/components/index.ts`:

```ts
export * from './AccountPanel';
```

- [ ] **Step 5: Run the test and watch it pass**

Run: `cd app && npx vitest run src/features/auth/components/AccountPanel.test.tsx`
Expected: PASS, 9 tests. If the `Suporte` or `Sair` name queries fail because the accessible name includes the icon, adjust the query to `{ name: /Suporte/ }` — do **not** relax the assertion to `getByText`, the role matters.

- [ ] **Step 6: Commit**

```bash
git add app/src/features/auth/components/AccountPanel.tsx app/src/features/auth/components/AccountPanel.test.tsx app/src/features/auth/components/index.ts
git commit -m "feat(app): add the account panel"
```

---

## Task 4: `AccountSurface` (`app/`)

Owns the URL param and the drawer/popover choice.

**Files:**
- Create: `app/src/components/layout/AccountSurface.tsx`
- Create: `app/src/components/layout/AccountSurface.test.tsx`
- Modify: `app/src/components/layout/index.ts`

**Interfaces:**
- Consumes: `AccountPanel`, `AccountPane` (Task 3).
- Produces:
  ```ts
  export const ACCOUNT_PARAM = 'account'
  export function useAccountSurface(): {
    isOpen: boolean
    pane: AccountPane
    open: () => void
    close: () => void
    setPane: (pane: AccountPane) => void
  }
  export interface AccountSurfaceProps { trigger: React.ReactNode }
  export function AccountSurface(props: AccountSurfaceProps): JSX.Element
  ```
  Task 5 renders `<AccountSurface trigger={<AccountTrigger />} />` inside `Header`.

- [ ] **Step 1: Write the failing test**

Create `app/src/components/layout/AccountSurface.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { AccountSurface } from './AccountSurface'

vi.mock('@/features/auth', () => ({
  AccountPanel: ({ pane, onPaneChange }: { pane: string; onPaneChange: (p: string) => void }) => (
    <div>
      <span data-testid="pane">{pane}</span>
      <button onClick={() => onPaneChange('theme')}>to theme</button>
      <button onClick={() => onPaneChange('root')}>to root</button>
    </div>
  ),
}))

vi.mock('@/features/feedback', () => ({ FeedbackDialog: () => null }))

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="search">{location.search}</span>
}

function renderSurface(initialEntry = '/cultivars') {
  return render(
    <ChakraProvider value={defaultSystem}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AccountSurface trigger={<button>open account</button>} />
        <LocationProbe />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('AccountSurface', () => {
  it('is closed with no param', () => {
    renderSurface()
    expect(screen.queryByTestId('pane')).not.toBeInTheDocument()
  })

  it('opens by writing account=root to the URL', async () => {
    renderSurface()
    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    expect(screen.getByTestId('search').textContent).toContain('account=root')
  })

  it('opens on the root pane when the param says root', () => {
    renderSurface('/cultivars?account=root')
    expect(screen.getByTestId('pane')).toHaveTextContent('root')
  })

  it('opens straight onto a detail pane from the URL', () => {
    renderSurface('/cultivars?account=theme')
    expect(screen.getByTestId('pane')).toHaveTextContent('theme')
  })

  it('treats an unknown param value as the root pane', () => {
    renderSurface('/cultivars?account=nonsense')
    expect(screen.getByTestId('pane')).toHaveTextContent('root')
  })

  it('writes the pane to the URL so back steps between panes', async () => {
    renderSurface('/cultivars?account=root')
    await userEvent.click(screen.getByRole('button', { name: 'to theme' }))
    expect(screen.getByTestId('search').textContent).toContain('account=theme')
  })

  it('preserves other search params', async () => {
    renderSurface('/cultivars?q=brachiaria')
    await userEvent.click(screen.getByRole('button', { name: 'open account' }))
    expect(screen.getByTestId('search').textContent).toContain('q=brachiaria')
  })
})
```

- [ ] **Step 2: Run the test and watch it fail**

Run: `cd app && npx vitest run src/components/layout/AccountSurface.test.tsx`
Expected: FAIL — cannot resolve `./AccountSurface`.

- [ ] **Step 3: Implement**

Create `app/src/components/layout/AccountSurface.tsx`:

```tsx
/* eslint-disable react-refresh/only-export-components -- useAccountSurface is
   consumed by Header's trigger as well as this file's own AccountSurface. */
import { useState } from 'react'
import { Box, Drawer, Popover, Portal, useBreakpointValue } from '@chakra-ui/react'
import { useSearchParams } from 'react-router-dom'
import { AccountPanel, type AccountPane } from '@/features/auth'
import { FeedbackDialog } from '@/features/feedback'
import { useLanguage } from '@/i18n'

export const ACCOUNT_PARAM = 'account'

const PANES: AccountPane[] = ['root', 'theme', 'language']

export function useAccountSurface() {
  const [searchParams, setSearchParams] = useSearchParams()
  const raw = searchParams.get(ACCOUNT_PARAM)
  const isOpen = raw !== null
  const pane: AccountPane = PANES.includes(raw as AccountPane) ? (raw as AccountPane) : 'root'

  // replace: true on pane changes would break the back button, which is the
  // whole reason the pane lives in the URL.
  const setPane = (next: AccountPane) => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current)
      params.set(ACCOUNT_PARAM, next)
      return params
    })
  }

  const close = () => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current)
      params.delete(ACCOUNT_PARAM)
      return params
    })
  }

  return { isOpen, pane, open: () => setPane('root'), close, setPane }
}

export interface AccountSurfaceProps {
  trigger: React.ReactNode
}

export function AccountSurface({ trigger }: AccountSurfaceProps) {
  const { t } = useLanguage()
  const { isOpen, pane, open, close, setPane } = useAccountSurface()
  const [supportOpen, setSupportOpen] = useState(false)
  const variant = useBreakpointValue({ base: 'drawer', md: 'popover' }, { ssr: false }) ?? 'drawer'

  // The feedback form is a task, not a setting: it leaves the panel rather
  // than nesting a dialog inside a drawer and fighting the focus trap.
  const handleOpenSupport = () => {
    close()
    setSupportOpen(true)
  }

  const panel = (
    <AccountPanel pane={pane} onPaneChange={setPane} onClose={close} onOpenSupport={handleOpenSupport} />
  )

  const triggerBox = (
    <Box onClick={open} display="inline-flex">
      {trigger}
    </Box>
  )

  return (
    <>
      {variant === 'popover' ? (
        <Popover.Root open={isOpen} onOpenChange={(e) => (e.open ? open() : close())} positioning={{ placement: 'bottom-end' }}>
          <Popover.Trigger asChild>{triggerBox}</Popover.Trigger>
          <Portal>
            <Popover.Positioner>
              <Popover.Content
                width="360px"
                bg="surface"
                borderRadius="2xl"
                boxShadow="lg"
                borderColor="border"
                overflow="hidden"
                aria-label={t('account.title')}
              >
                {panel}
              </Popover.Content>
            </Popover.Positioner>
          </Portal>
        </Popover.Root>
      ) : (
        <>
          {triggerBox}
          <Drawer.Root open={isOpen} onOpenChange={(e) => (e.open ? open() : close())} placement="bottom">
            <Portal>
              <Drawer.Backdrop />
              <Drawer.Positioner>
                <Drawer.Content
                  borderTopRadius="4xl"
                  bg="surface"
                  pb="env(safe-area-inset-bottom)"
                  maxH="calc(100dvh - max(env(safe-area-inset-top), 16px))"
                  overflowY="auto"
                >
                  <Drawer.Title srOnly>{t('account.title')}</Drawer.Title>
                  {panel}
                </Drawer.Content>
              </Drawer.Positioner>
            </Portal>
          </Drawer.Root>
        </>
      )}
      <FeedbackDialog open={supportOpen} onOpenChange={setSupportOpen} />
    </>
  )
}
```

- [ ] **Step 4: Export it**

Add to `app/src/components/layout/index.ts`:

```ts
export * from './AccountSurface';
```

- [ ] **Step 5: Run the test and watch it pass**

Run: `cd app && npx vitest run src/components/layout/AccountSurface.test.tsx`
Expected: PASS, 7 tests. jsdom reports no media-query match, so `useBreakpointValue` resolves to `base` — the drawer — and the trigger is a plain child. That is why the test asserts on the URL, not on which surface rendered; which surface renders is browser-verified in Task 13.

- [ ] **Step 6: Commit**

```bash
git add app/src/components/layout/AccountSurface.tsx app/src/components/layout/AccountSurface.test.tsx app/src/components/layout/index.ts
git commit -m "feat(app): add the account surface"
```

---

## Task 5: Controlled `FeedbackDialog` (`app/`)

The dialog currently owns its open state and renders its own trigger button in the header. The panel's Suporte row must drive it.

**Files:**
- Modify: `app/src/features/feedback/components/FeedbackDialog.tsx`
- Modify: `app/src/features/feedback/components/FeedbackDialog.test.tsx` if it exists (check first: `ls app/src/features/feedback/components/`)

**Interfaces:**
- Produces: `export function FeedbackDialog(props: { open: boolean; onOpenChange: (open: boolean) => void })`. Task 4 already calls it this way.

- [ ] **Step 1: Read the current file**

Read `app/src/features/feedback/components/FeedbackDialog.tsx` in full. It holds `isOpen` at line 21 and wires it at line 121. Its trigger is the `Dialog.Trigger` subtree inside that component.

- [ ] **Step 2: Make it controlled**

- Add the props interface and destructure `{ open, onOpenChange }`.
- Delete the `const [isOpen, setIsOpen] = useState(false)` line.
- Replace `<Dialog.Root open={isOpen} onOpenChange={(e) => setIsOpen(e.open)}>` with `<Dialog.Root open={open} onOpenChange={(e) => onOpenChange(e.open)}>`.
- Delete the `Dialog.Trigger` element and its button entirely. The panel is the only trigger now.
- Replace every other `setIsOpen(false)` (there is at least one, on successful submit) with `onOpenChange(false)`.

- [ ] **Step 3: Update the existing test if there is one**

If `FeedbackDialog.test.tsx` exists, it will render the component and click its trigger. Replace that with rendering `<FeedbackDialog open onOpenChange={vi.fn()} />` directly and asserting the form is present; add a case that submitting calls `onOpenChange(false)`.

- [ ] **Step 4: Run the feedback tests**

Run: `cd app && npx vitest run src/features/feedback`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/src/features/feedback
git commit -m "refactor(app): make the feedback dialog controlled"
```

---

## Task 6: Header trigger, and delete the profile page (`app/`)

**Files:**
- Modify: `app/src/components/layout/Header.tsx`
- Modify: `app/src/App.tsx` (delete line 9's import and line 40's route)
- Modify: `app/src/constants/navigation.ts`
- Delete: `app/src/features/auth/components/ProfilePage.tsx`
- Modify: `app/src/features/auth/components/index.ts` (drop the `ProfilePage` export if present)
- Modify: `app/src/i18n/translations/{pt,en,es}.ts` (remove `nav.profile`)
- Test: `app/src/components/layout/Header.test.tsx` (create if absent)

**Interfaces:**
- Consumes: `AccountSurface` (Task 4).
- Produces: a `Header` whose only trailing control is the account trigger.

- [ ] **Step 1: Write the failing header test**

Create or extend `app/src/components/layout/Header.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { LanguageProvider } from '@/i18n'
import { Header } from './Header'

vi.mock('@/components/layout/AccountSurface', () => ({
  AccountSurface: ({ trigger }: { trigger: React.ReactNode }) => <div>{trigger}</div>,
}))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))
vi.mock('@/features/auth', () => ({ useAuth: () => ({ brand: { name: 'Boa Vista', logo_image_id: null } }) }))

describe('Header', () => {
  it('renders exactly one trailing control, the account trigger', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <MemoryRouter>
          <LanguageProvider>
            <Header />
          </LanguageProvider>
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(screen.getByRole('button', { name: 'Conta' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Toggle color mode|Tema/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Idioma' })).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd app && npx vitest run src/components/layout/Header.test.tsx`
Expected: FAIL — the theme and language controls are still there.

- [ ] **Step 3: Rewrite the header's trailing side**

In `app/src/components/layout/Header.tsx`:

- Delete the `LanguageSwitcher` function (lines 19–79) and the now-unused imports: `LuGlobe`, `LuCheck`, `Menu`, `Portal`, `Button`, `ColorModeButton`, `FeedbackDialog`, and `type Language`.
- Replace the trailing `<HStack>` (lines 131–135) with `<AccountSurface trigger={<AccountTrigger />} />`.
- Add the trigger component above `Header`:

```tsx
function AccountTrigger() {
  const { t } = useLanguage()
  const { brand } = useAuth()
  const { url: brandLogoUrl } = useImageURL(brand?.logo_image_id)
  const initials = brand?.name?.split(' ').slice(0, 2).map((word) => word[0]).join('').toUpperCase()

  return (
    <Flex
      as="button"
      type="button"
      aria-label={t('account.trigger')}
      align="center"
      justify="center"
      boxSize="48px"
      flexShrink={0}
      borderRadius="full"
      _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
    >
      <Flex
        align="center"
        justify="center"
        boxSize="36px"
        borderRadius="full"
        overflow="hidden"
        bg="secondaryContainer"
        color="onSecondaryContainer"
      >
        {brandLogoUrl ? (
          <Image src={brandLogoUrl} alt="" w="full" h="full" objectFit="cover" />
        ) : initials ? (
          <Text textStyle="label">{initials}</Text>
        ) : (
          <LuCircleUser size={18} />
        )}
      </Flex>
    </Flex>
  )
}
```

New imports needed: `Image` from `@chakra-ui/react`, `LuCircleUser` from `react-icons/lu`, `useAuth` from `@/features/auth`, `useImageURL` from `@/features/images`, `AccountSurface` from `./AccountSurface`.

If `secondaryContainer`/`onSecondaryContainer` are not defined in `app/src/theme/semantic.ts`, use `surfaceContainer`/`text` instead — check before assuming; commit `43300a9` added those roles.

- [ ] **Step 4: Delete the profile page and its route**

- `git rm app/src/features/auth/components/ProfilePage.tsx`
- In `app/src/App.tsx`: delete the import at line 9 and the route at line 40.
- In `app/src/features/auth/components/index.ts`: delete the `ProfilePage` export if present.

- [ ] **Step 5: Cut the nav to three destinations**

In `app/src/constants/navigation.ts`: delete the `nav.profile` entry and drop `LuUser` from the import. Then remove the `profile` key from the `nav` section in all three of `app/src/i18n/translations/{pt,en,es}.ts`.

- [ ] **Step 6: Run the whole app suite**

Run: `cd app && npm test`
Expected: PASS. The three navigation tests (`NavigationBar.test.tsx`, `NavigationRail.test.tsx`, `NavigationDrawer.test.tsx`) assert four items each — update them to three. Any test importing `ProfilePage` must be deleted along with it.

- [ ] **Step 7: Full verification**

Run: `cd app && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all clean.

- [ ] **Step 8: Commit**

```bash
git add -A app
git commit -m "feat(app): replace the header chrome with an account trigger"
```

---

## Task 7: `app/` review checkpoint

- [ ] **Step 1: Re-read the spec's §4 and §5 against what shipped**

Confirm every row in the panel table exists, the URL contract holds, and the Footer was not touched.

- [ ] **Step 2: Confirm no orphans**

Run: `cd app && grep -rn "ProfilePage\|nav.profile\|ColorModeButton" src/`
Expected: no hits outside `src/components/ui/color-mode.tsx`, which still *defines* `ColorModeButton`. Leave the definition — P5 may want it — but nothing should render it.

---

## Task 8: Tri-state theme and account strings (`admin/`)

Mirror of Tasks 1 and 2, in `admin/`.

**Files:**
- Modify: `admin/src/components/ui/use-color-mode.ts`
- Create: `admin/src/components/ui/use-color-mode.test.ts`
- Modify: `admin/src/i18n/translations/{pt,en,es}.ts`

**Interfaces:**
- Produces: `useThemePreference` in `admin`, and an `account` section plus a `pageTitles` section.

- [ ] **Step 1: Copy Task 1's hook and test into `admin/`**

Byte-identical to Task 1's Step 3 and Step 1, only the import path root differs (it does not — both use `next-themes` directly). Verify `admin/src/components/ui/use-color-mode.ts` matches `app/`'s before appending; if it has drifted, append the same `useThemePreference` block regardless.

- [ ] **Step 2: Add the `account` section to all three `admin` locales**

Same keys as Task 2, minus `support` (admin has no feedback feature), plus `profile`:

```ts
  account: {
    trigger: 'Conta',
    title: 'Conta',
    back: 'Voltar',
    theme: 'Tema',
    themeLight: 'Claro',
    themeDark: 'Escuro',
    themeSystem: 'Sistema',
    language: 'Idioma',
    profile: 'Perfil',
  },
```

English: `Account` / `Account` / `Back` / `Theme` / `Light` / `Dark` / `System` / `Language` / `Profile`.
Spanish: `Cuenta` / `Cuenta` / `Volver` / `Tema` / `Claro` / `Oscuro` / `Sistema` / `Idioma` / `Perfil`.

- [ ] **Step 3: Add a `pageTitles` section to all three `admin` locales**

```ts
  pageTitles: {
    partners: 'Parceiros',
    brands: 'Marcas',
    standards: 'Padrões',
    cultivars: 'Cultivares',
    users: 'Usuários',
    profile: 'Perfil',
  },
```

English: `Partners` / `Brands` / `Standards` / `Cultivars` / `Users` / `Profile`.
Spanish: `Socios` / `Marcas` / `Estándares` / `Cultivares` / `Usuarios` / `Perfil`.

Use each page's existing heading string as the source of truth for the Portuguese wording — read the six components first and match what they already display rather than inventing new labels.

- [ ] **Step 4: Verify**

Run: `cd admin && npx vitest run src/components/ui/use-color-mode.test.ts && npx tsc -b --noEmit`
Expected: PASS and clean.

- [ ] **Step 5: Commit**

```bash
git add admin/src/components/ui admin/src/i18n
git commit -m "feat(admin): expose the theme preference and add account strings"
```

---

## Task 9: `AccountPanel` (`admin/`)

**Files:**
- Create: `admin/src/features/auth/components/AccountPanel.tsx`
- Create: `admin/src/features/auth/components/AccountPanel.test.tsx`
- Modify: `admin/src/features/auth/components/index.ts`

**Interfaces:**
- Produces: the same `AccountPane` type and `AccountPanelProps` as Task 3, **minus** `onOpenSupport`:
  ```ts
  export interface AccountPanelProps {
    pane: AccountPane
    onPaneChange: (pane: AccountPane) => void
    onClose: () => void
  }
  ```

- [ ] **Step 1: Write the failing test**

Adapt Task 3's test file: same structure, but the identity assertions check the user's name and email, there is a `Perfil` row linking to `/profile`, and there is no Suporte row. Read `admin/src/features/auth/context/AuthContext.ts` first for the exact context shape (`user`, `handleLogout`, `userIsSuperuser`) — do not assume it matches `app/`'s.

```tsx
  it('shows the user identity', () => {
    renderPanel()
    expect(screen.getByText('Samuel')).toBeInTheDocument()
    expect(screen.getByText('samuel@example.com')).toBeInTheDocument()
  })

  it('links to the profile page and closes on the way', async () => {
    const onClose = vi.fn()
    renderPanel({ onClose })
    const link = screen.getByRole('link', { name: /Perfil/ })
    expect(link).toHaveAttribute('href', '/profile')
    await userEvent.click(link)
    expect(onClose).toHaveBeenCalled()
  })

  it('has no support row', () => {
    renderPanel()
    expect(screen.queryByRole('button', { name: /Suporte/ })).not.toBeInTheDocument()
  })
```

Keep Task 3's theme, language, back, and sign-out cases verbatim.

- [ ] **Step 2: Run it and watch it fail**

Run: `cd admin && npx vitest run src/features/auth/components/AccountPanel.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Copy Task 3's `AccountPanel.tsx` and change exactly three things:

1. Replace `BrandIdentity` with `UserIdentity`: the avatar circle from `Sidebar.tsx:196-222` (`useImageURL(user?.avatar_image_id)`, initials fallback, `LuCircleUser`), the user's name in `cardTitle`, the email in `bodySm`/`muted`. No copyable code, no partner line.
2. Replace the Suporte row block with a `Perfil` row rendered as a `RouterLink` to `/profile` that calls `onClose` — use the `Text asChild` + `RouterLink` idiom the legal footer already uses, so it is a real link with an `href`, not a button.
3. Drop `onOpenSupport` from the props and the `LuLifeBuoy` import.

Everything else — `Row`, `RadioPane`, the theme/language rows, sign-out, the legal footer — is unchanged. Two copies is the rule; do not attempt to share.

- [ ] **Step 4: Export and run**

Add `export * from './AccountPanel';` to `admin/src/features/auth/components/index.ts`.

Run: `cd admin && npx vitest run src/features/auth/components/AccountPanel.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add admin/src/features/auth/components
git commit -m "feat(admin): add the account panel"
```

---

## Task 10: `AccountSurface` and its two triggers (`admin/`)

**Files:**
- Create: `admin/src/components/layout/AccountSurface.tsx`
- Create: `admin/src/components/layout/AccountSurface.test.tsx`
- Modify: `admin/src/components/layout/Sidebar.tsx` (footer row becomes the `md`+ trigger; delete the standalone sign-out `IconButton` at lines ~240–256)
- Modify: `admin/src/components/layout/Header.tsx` (delete `ColorModeButton` at line 182 and `LanguageSwitcher` at line 183 and its function at line 20; `ProfileLink` at line 82 becomes the compact trigger)
- Modify: `admin/src/features/auth/components/ProfilePage.tsx` (delete the `LegalLink` rows at lines ~625–640 and the now-unused `LegalLink` component and `navigate("/legal/...")` calls)
- Modify: `admin/src/components/layout/index.ts`

**Interfaces:**
- Consumes: `AccountPanel` (Task 9).
- Produces: the same `useAccountSurface` / `AccountSurface` API as Task 4, without the `FeedbackDialog` wiring and without `onOpenSupport`.

- [ ] **Step 1: Write the failing test**

Copy Task 4's `AccountSurface.test.tsx` into `admin/`, dropping the `@/features/feedback` mock and pointing the `AccountPanel` mock at `@/features/auth`. All seven URL cases apply unchanged.

- [ ] **Step 2: Run it and watch it fail**

Run: `cd admin && npx vitest run src/components/layout/AccountSurface.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the surface**

Copy Task 4's `AccountSurface.tsx`, then: delete the `supportOpen` state, the `handleOpenSupport` function, the `FeedbackDialog` import and element, and the `onOpenSupport` prop passed to the panel. Change the popover placement to `{ placement: 'top-start' }` — admin's `md`+ anchor is the sidebar footer, which opens upward.

- [ ] **Step 4: Wire the sidebar footer trigger**

In `admin/src/components/layout/Sidebar.tsx`:

- Replace the footer's `<RouterLink to="/profile" ...>` wrapper with a `<button type="button">` carrying `aria-label={t('account.trigger')}`; keep the avatar, name, and email markup inside it untouched.
- Wrap it: `<AccountSurface trigger={<AccountFooterRow />} />`, where `AccountFooterRow` is that button extracted into a local component in the same file.
- Delete the standalone sign-out `IconButton` and the `collapseOnMobile` call on the old link. Sign-out now lives in the panel, so the P1 comment about it rendering in both states goes with it.
- The row must still render in both collapsed and expanded states, which it does — that is what makes deleting the separate button safe.

- [ ] **Step 5: Wire the compact-width trigger and strip the header**

In `admin/src/components/layout/Header.tsx`:

- Delete the `LanguageSwitcher` function (line 20 onward) and the `<ColorModeButton />` and `<LanguageSwitcher />` elements at lines 182–183, plus their now-unused imports.
- Change `ProfileLink` (line 82) from a `RouterLink` to a `button` with `aria-label={t('account.trigger')}`, dropping the `isActive` border logic (there is no `/profile` route match to reflect any more) and the `useLocation` import if unused.
- Wrap it in `<AccountSurface trigger={<ProfileLink />} />`. Keep its `display={{ base: 'flex', lg: 'none' }}` — below `lg` the sidebar is hidden, so this is the only trigger there.

Note the breakpoint mismatch and resolve it: the sidebar hides below `lg`, but `AccountSurface` switches drawer→popover at `md`. Between `md` and `lg` the header trigger would open a popover with no visible sidebar — which is fine and correct, since it anchors to the header button. Confirm this in the browser in Task 13 at 800px.

- [ ] **Step 6: Strip legal from the admin profile page**

Delete the two `LegalLink` rows and the `LegalLink` component from `admin/src/features/auth/components/ProfilePage.tsx`, plus the `LuShield`/`LuFileText`/`LuChevronRight` imports if they become unused. Legal now lives in the panel footer.

- [ ] **Step 7: Run the admin suite**

Run: `cd admin && npm test`
Expected: PASS. `Sidebar.test.tsx` asserts on the sign-out `IconButton` and the profile link — rewrite those cases to assert the trigger button exists in both collapsed and expanded states instead.

- [ ] **Step 8: Full verification**

Run: `cd admin && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: clean.

- [ ] **Step 9: Commit**

```bash
git add -A admin
git commit -m "feat(admin): add the account surface and its two triggers"
```

---

## Task 11: `usePageHeader` and `<PageActions>` (`admin/`)

**Files:**
- Create: `admin/src/components/layout/PageHeaderContext.tsx`
- Create: `admin/src/components/layout/PageHeaderContext.test.tsx`
- Modify: `admin/src/components/layout/Header.tsx` (title slot centre, actions slot trailing)
- Modify: `admin/src/App.tsx` (mount the provider above the shell)
- Modify: `admin/src/components/layout/index.ts`

**Interfaces:**
- Produces:
  ```ts
  export function PageHeaderProvider(props: { children: React.ReactNode }): JSX.Element
  export function usePageHeader(titleKey: DictKey | null): void
  export function PageActions(props: { children: React.ReactNode }): React.ReactPortal | null
  export function usePageHeaderTitle(): DictKey | null   // Header consumes this
  ```
  Task 12 calls `usePageHeader` and `PageActions` from six pages.

**Why two mechanisms:** the title is a string, a stable effect dependency. Actions are JSX, whose identity changes on every render — passing them through an effect would loop unless every page memoized. The portal sidesteps it entirely.

- [ ] **Step 1: Write the failing test**

Create `admin/src/components/layout/PageHeaderContext.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PageHeaderProvider, usePageHeader, usePageHeaderTitle, PageActions } from './PageHeaderContext'

function HeaderProbe() {
  const titleKey = usePageHeaderTitle()
  return (
    <div>
      <span data-testid="title">{titleKey ?? 'none'}</span>
      <div id="page-actions-slot" data-testid="slot" />
    </div>
  )
}

function Page({ titleKey }: { titleKey: 'pageTitles.users' | null }) {
  usePageHeader(titleKey)
  return (
    <PageActions>
      <button>Novo usuário</button>
    </PageActions>
  )
}

describe('PageHeaderContext', () => {
  it('starts with no title', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('none')
  })

  it('publishes a page title', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('pageTitles.users')
  })

  it('clears the title when the page unmounts', () => {
    const { rerender } = render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    rerender(
      <PageHeaderProvider>
        <HeaderProbe />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('none')
  })

  it('portals actions into the header slot', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('slot')).toContainElement(screen.getByRole('button', { name: 'Novo usuário' }))
  })
})
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd admin && npx vitest run src/components/layout/PageHeaderContext.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `admin/src/components/layout/PageHeaderContext.tsx`:

```tsx
/* eslint-disable react-refresh/only-export-components -- the provider, the two
   hooks and PageActions are one unit; splitting them would create three public
   surfaces for one mechanism. */
import { createContext, useContext, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { DictKey } from '@/i18n'

export const PAGE_ACTIONS_SLOT_ID = 'page-actions-slot'

interface PageHeaderContextValue {
  titleKey: DictKey | null
  setTitleKey: (key: DictKey | null) => void
}

const PageHeaderContext = createContext<PageHeaderContextValue | null>(null)

export function PageHeaderProvider({ children }: { children: React.ReactNode }) {
  const [titleKey, setTitleKey] = useState<DictKey | null>(null)
  return (
    <PageHeaderContext.Provider value={{ titleKey, setTitleKey }}>{children}</PageHeaderContext.Provider>
  )
}

function usePageHeaderContext() {
  const context = useContext(PageHeaderContext)
  if (!context) throw new Error('usePageHeader must be used within a PageHeaderProvider')
  return context
}

export function usePageHeaderTitle(): DictKey | null {
  return usePageHeaderContext().titleKey
}

// A DictKey is a string, so it is a stable effect dependency. Actions are JSX
// and are not, which is why they travel by portal instead.
export function usePageHeader(titleKey: DictKey | null): void {
  const { setTitleKey } = usePageHeaderContext()
  useEffect(() => {
    setTitleKey(titleKey)
    return () => setTitleKey(null)
  }, [titleKey, setTitleKey])
}

export function PageActions({ children }: { children: React.ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)

  // The header mounts in the same commit as the page, so the slot is not in
  // the DOM during the page's first render — resolve it in an effect.
  useEffect(() => {
    setSlot(document.getElementById(PAGE_ACTIONS_SLOT_ID))
  }, [])

  if (!slot) return null
  return createPortal(children, slot)
}
```

- [ ] **Step 4: Run and watch it pass**

Run: `cd admin && npx vitest run src/components/layout/PageHeaderContext.test.tsx`
Expected: PASS, 4 tests.

- [ ] **Step 5: Wire the header slots**

In `admin/src/components/layout/Header.tsx`, between the leading `HStack` (line 141) and the trailing one (line 181), add the centre title, and give the trailing side the actions slot:

```tsx
      <Text textStyle="cardTitle" color="text" truncate flexShrink={1} minW={0} px={4}>
        {titleKey ? t(titleKey) : ''}
      </Text>

      <HStack gap={{ base: 1, sm: 2 }} flexShrink={0} justify="flex-end">
        <HStack id={PAGE_ACTIONS_SLOT_ID} gap={2} />
        <AccountSurface trigger={<ProfileLink />} />
      </HStack>
```

with `const titleKey = usePageHeaderTitle()` in the component body. The leading `HStack` currently has `flex="1 1 auto"` — change it to `flex="0 1 auto"` so the title is not pushed off-centre by a long app name.

- [ ] **Step 6: Mount the provider**

In `admin/src/App.tsx`, wrap the shell (the element rendering `Sidebar` + `Header` + routes) in `<PageHeaderProvider>`. It must sit above both the header and the routes, or the header cannot read what a page published.

- [ ] **Step 7: Verify**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint`
Expected: clean.

- [ ] **Step 8: Commit**

```bash
git add admin/src/components/layout admin/src/App.tsx
git commit -m "feat(admin): give the header a page title and an actions slot"
```

---

## Task 12: Move six pages' headings and actions into the header (`admin/`)

**Files:**
- Modify: `admin/src/features/partners/components/PartnersGrid.tsx`
- Modify: `admin/src/features/brands/components/BrandsGrid.tsx`
- Modify: `admin/src/features/standards/components/StandardsPage.tsx`
- Modify: `admin/src/features/cultivars/components/CultivarsTable.tsx`
- Modify: `admin/src/features/users/components/UsersTable.tsx`
- Modify: `admin/src/features/auth/components/ProfilePage.tsx`

(Confirm each path with `grep -n "Route path" admin/src/App.tsx` and follow the imports — the component names are certain, the directories are not.)

**Interfaces:**
- Consumes: `usePageHeader`, `PageActions` (Task 11); `pageTitles.*` (Task 8).

Per page, the same four moves. Do them one page at a time, running that page's test after each.

- [ ] **Step 1: `PartnersGrid`**

- Add `usePageHeader('pageTitles.partners')` at the top of the component body.
- Delete the page's own heading element (a `Heading` or `Text` rendering the page name).
- Wrap its top-level action buttons — the "new partner" style button, and any search field that belongs beside it — in `<PageActions>`. Leave in-row and in-table controls alone.
- Run: `cd admin && npx vitest run src/features/partners`

- [ ] **Step 2: `BrandsGrid`** — same four moves, `'pageTitles.brands'`. Run `npx vitest run src/features/brands`.

- [ ] **Step 3: `StandardsPage`** — same, `'pageTitles.standards'`. Run `npx vitest run src/features/standards`.

- [ ] **Step 4: `CultivarsTable`** — same, `'pageTitles.cultivars'`. Run `npx vitest run src/features/cultivars`.

- [ ] **Step 5: `UsersTable`** — same, `'pageTitles.users'`. Run `npx vitest run src/features/users`.

- [ ] **Step 6: `ProfilePage`** — `usePageHeader('pageTitles.profile')` and delete its own page heading. It has no top-level action buttons; its per-section buttons stay where they are.

- [ ] **Step 7: Fix the tests that asserted on in-page headings**

Any test doing `getByRole('heading', { name: 'Usuários' })` now fails, because the heading moved into the header, which those tests do not render. Change them to assert on the grid's content instead, or render the page inside `PageHeaderProvider` with a probe. Do not delete the assertion without replacing it.

- [ ] **Step 8: Full verification**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all clean.

- [ ] **Step 9: Commit**

```bash
git add -A admin
git commit -m "feat(admin): move page titles and actions into the top app bar"
```

---

## Task 13: Browser verification and close-out

jsdom cannot prove this phase works: it applies no media queries, runs no focus trap, and has no history stack a hardware back button touches.

**Files:**
- Modify: `docs/superpowers/specs/2026-08-07-navigation-p4-account-menu-design.md` (append an outcome section)

- [ ] **Step 1: Launch both apps**

Consult the `run-sator` skill first. Use `./run up` from the repo root, and `./run down` when finished — port 8080 gets squatted otherwise.

- [ ] **Step 2: Drive Firefox**

Use the `playwright-firefox` skill — this machine has no Chrome. Check each of these at **390px, 800px and 1440px**, in **both colour modes**, in **both apps**:

1. The trigger opens the surface: drawer below `md`, popover at `md`+.
2. Selecting a theme applies immediately and the row shows the new value; `System` follows the OS setting.
3. Selecting a language applies immediately.
4. Back from a detail pane returns to the root pane; back again closes the surface; back again leaves the page. Three distinct steps.
5. Focus is trapped inside the drawer and returns to the trigger on close.
6. The popover does not jump when a detail pane pushes.
7. `app/`: Suporte closes the panel and opens the feedback dialog, and the dialog is usable.
8. `app/`: the bottom bar has three destinations and the Footer's partner logos still render.
9. `admin/`: the sidebar footer row opens the panel upward at 1440px; the header avatar opens it at 390px and 800px.
10. `admin/`: each of the six pages shows its title in the header and its actions in the header's trailing slot.

- [ ] **Step 3: Record the outcome**

Append a `## Outcome` section to the P4 spec: what was verified, at which widths, and anything found and deferred. Follow the shape of P3's outcome record (`git show cc6fa30`).

- [ ] **Step 4: Stop the services**

Run: `./run down`

- [ ] **Step 5: Commit**

```bash
git add docs
git commit -m "docs: record P4's browser verification"
```

- [ ] **Step 6: Update `CLAUDE.md`**

Move P4 from "next" to landed in the CURRENT PROGRAM block, and name P5 as next with its inputs: the `PdfPreviewDialog` full-screen-below-`md` decision, `FeedbackDialog` as a bottom sheet, and the items P1 recorded. Commit separately.

---

## Self-review notes

**Spec coverage.** §4 panel → Tasks 3, 9. §5 presentation and triggers → Tasks 4, 6, 10. §6 admin top app bar → Tasks 11, 12. §7 i18n → Tasks 2, 8. §8 verification → every task's own run plus Task 13. §3's decisions: param not route (Task 4), no redirect (Task 6 deletes the route outright), pane in the URL (Task 4), same shape both apps (Tasks 3 and 9), no segmented controls (Task 3's `RadioPane`), feedback not rebuilt (Tasks 4 and 5), actions by portal (Task 11).

**Known soft spots, flagged rather than hidden.** Task 12's per-page edits are described by their shape, not by literal code, because the six files have not been read line by line — the implementer must read each page first. Task 8's Portuguese page titles must be taken from what each page already displays. Task 10's `md`/`lg` breakpoint mismatch between the sidebar and the surface is called out and pushed to browser verification rather than guessed at.
