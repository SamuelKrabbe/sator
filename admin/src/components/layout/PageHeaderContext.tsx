/* eslint-disable react-refresh/only-export-components -- the provider, the two
   hooks and PageActions are one unit; splitting them would create three public
   surfaces for one mechanism. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { HStack, useBreakpointValue } from '@chakra-ui/react'
import type { DictKey } from '@/i18n'

export const PAGE_ACTIONS_SLOT_ID = 'page-actions-slot'

interface PageHeaderContextValue {
  titleKey: DictKey | null
  setTitleKey: (key: DictKey | null) => void
  /** A record page's parent list: the phone app bar's back arrow goes there. */
  backTo: string | null
  setBackTo: (path: string | null) => void
  // One flag here makes "one overlay open at a time" structural: tracking it per
  // instance let two absolute panels stack on the same row with no winner.
  openOverlayId: string | null
  openOverlay: (id: string) => void
  closeOverlay: (id: string) => void
}

const PageHeaderContext = createContext<PageHeaderContextValue | null>(null)

export function PageHeaderProvider({ children }: { children: React.ReactNode }) {
  const [titleKey, setTitleKey] = useState<DictKey | null>(null)
  const [backTo, setBackTo] = useState<string | null>(null)
  const [openOverlayId, setOpenOverlayId] = useState<string | null>(null)

  const openOverlay = useCallback((id: string) => setOpenOverlayId(id), [])
  // Clears only if this id still owns the open slot, so a late unmount cannot close
  // whichever overlay took over.
  const closeOverlay = useCallback(
    (id: string) => setOpenOverlayId((current) => (current === id ? null : current)),
    [],
  )

  // Every routed page consumes this, so an unmemoized literal re-rendered the whole
  // page whenever one overlay opened.
  const value = useMemo(
    () => ({ titleKey, setTitleKey, backTo, setBackTo, openOverlayId, openOverlay, closeOverlay }),
    [titleKey, setTitleKey, backTo, setBackTo, openOverlayId, openOverlay, closeOverlay],
  )

  return <PageHeaderContext.Provider value={value}>{children}</PageHeaderContext.Provider>
}

function usePageHeaderContext() {
  const context = useContext(PageHeaderContext)
  if (!context) throw new Error('usePageHeader must be used within a PageHeaderProvider')
  return context
}

export function usePageHeaderTitle(): DictKey | null {
  return usePageHeaderContext().titleKey
}

export function usePageHeaderBack(): string | null {
  return usePageHeaderContext().backTo
}

// Consumed by HeaderActionOverlay (mutual exclusion) and by Header (to
// `inert` the app name / avatar while any panel covers the bar).
export function useHeaderOverlay() {
  const { openOverlayId, openOverlay, closeOverlay } = usePageHeaderContext()
  return { openOverlayId, openOverlay, closeOverlay }
}

// A DictKey is a string, so it is a stable effect dependency. Actions are JSX
// and are not, which is why they travel by portal instead.
export function usePageHeader(titleKey: DictKey | null, backTo: string | null = null): void {
  const { setTitleKey, setBackTo } = usePageHeaderContext()
  useEffect(() => {
    setTitleKey(titleKey)
    setBackTo(backTo)
    return () => {
      setTitleKey(null)
      setBackTo(null)
    }
  }, [titleKey, backTo, setTitleKey, setBackTo])
}

// From md the actions are a toolbar above the content they act on, as in Cloud
// Console: search and filters at the start, create (always last) at the end. Below
// md the 52px top app bar holds them as icons, the M3 phone shape.
export function PageActions({ children }: { children: React.ReactNode }) {
  const inToolbar = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false
  const [slot, setSlot] = useState<HTMLElement | null>(null)

  // The slot is not in the DOM during the page's first render, so it resolves in an
  // effect — a one-shot DOM sync, not a derived-state loop.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSlot(document.getElementById(PAGE_ACTIONS_SLOT_ID))
  }, [])

  if (inToolbar) {
    return (
      <HStack gap={2} mb={6} flexWrap="wrap" css={{ "& > :last-child": { marginInlineStart: "auto" } }}>
        {children}
      </HStack>
    )
  }
  if (!slot) return null
  return createPortal(children, slot)
}
