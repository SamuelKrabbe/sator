/* eslint-disable react-refresh/only-export-components -- the provider, the two
   hooks and PageActions are one unit; splitting them would create three public
   surfaces for one mechanism. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { DictKey } from '@/i18n'

export const PAGE_ACTIONS_SLOT_ID = 'page-actions-slot'

interface PageHeaderContextValue {
  titleKey: DictKey | null
  setTitleKey: (key: DictKey | null) => void
  // Sibling HeaderActionOverlay instances (e.g. BrandsGrid's search and
  // partner filter) previously tracked `expanded` independently, so both
  // could open at once and both stacked absolute panels on the same
  // insetInline={0} row with no defined winner. One flag here, owned by the
  // same provider that owns the actions slot, makes "one open at a time"
  // structural instead of a convention each page has to keep.
  openOverlayId: string | null
  openOverlay: (id: string) => void
  closeOverlay: (id: string) => void
}

const PageHeaderContext = createContext<PageHeaderContextValue | null>(null)

export function PageHeaderProvider({ children }: { children: React.ReactNode }) {
  const [titleKey, setTitleKey] = useState<DictKey | null>(null)
  const [openOverlayId, setOpenOverlayId] = useState<string | null>(null)

  const openOverlay = useCallback((id: string) => setOpenOverlayId(id), [])
  // Only clears if `id` is still the open one — an overlay that lost the
  // race (e.g. an unmount running after a different overlay already took
  // over) must not blow away whichever overlay is open now.
  const closeOverlay = useCallback(
    (id: string) => setOpenOverlayId((current) => (current === id ? null : current)),
    [],
  )

  // Every routed page calls usePageHeader/useHeaderOverlay, so an
  // unmemoized object literal here re-rendered every consumer on any field
  // change — opening one overlay re-rendered the whole hosting page instead
  // of just that overlay.
  const value = useMemo(
    () => ({ titleKey, setTitleKey, openOverlayId, openOverlay, closeOverlay }),
    [titleKey, setTitleKey, openOverlayId, openOverlay, closeOverlay],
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

// Consumed by HeaderActionOverlay (mutual exclusion) and by Header (to
// `inert` the app name / avatar while any panel covers the bar).
export function useHeaderOverlay() {
  const { openOverlayId, openOverlay, closeOverlay } = usePageHeaderContext()
  return { openOverlayId, openOverlay, closeOverlay }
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
  // the DOM during the page's first render — resolve it in an effect. The
  // disable is warranted: this is a one-shot sync with a DOM node that is
  // not committed at render time, not a derived-state loop.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSlot(document.getElementById(PAGE_ACTIONS_SLOT_ID))
  }, [])

  if (!slot) return null
  return createPortal(children, slot)
}
