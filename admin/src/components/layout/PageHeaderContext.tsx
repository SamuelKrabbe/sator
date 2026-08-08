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
  // the DOM during the page's first render — resolve it in an effect. Same
  // shape the linter's set-state-in-effect heuristic flags in
  // PartnersProvider/UsersProvider: a one-shot sync with something outside
  // React, not a derived-state loop.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSlot(document.getElementById(PAGE_ACTIONS_SLOT_ID))
  }, [])

  if (!slot) return null
  return createPortal(children, slot)
}
