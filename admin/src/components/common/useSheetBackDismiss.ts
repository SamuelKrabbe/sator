import { useEffect, useRef } from 'react'

// Each open sheet owns one history entry, so Android's back gesture closes the top sheet
// instead of leaving the page. Keys carry a per-load id: an entry restored after a reload
// belongs to no sheet.
const loadId = Math.random().toString(36).slice(2)
let nextKey = 0
const openSheets: { key: string; dismiss: () => void }[] = []
// Pops caused by removing an entry ourselves; a sheet opened meanwhile must survive them.
let ownPops = 0
let listening = false

const currentKey = () => (window.history.state as { sheetKey?: string } | null)?.sheetKey

function onPopState() {
  if (ownPops > 0) {
    ownPops--
    return
  }
  const kept = openSheets.findIndex((sheet) => sheet.key === currentKey()) + 1
  for (const sheet of openSheets.slice(kept).reverse()) sheet.dismiss()
}

export function useSheetBackDismiss(open: boolean, onDismiss: () => void) {
  const dismissRef = useRef(onDismiss)
  useEffect(() => {
    dismissRef.current = onDismiss
  })

  useEffect(() => {
    if (!open) return
    if (!listening) {
      window.addEventListener('popstate', onPopState)
      listening = true
    }
    const sheet = { key: `${loadId}:${nextKey++}`, dismiss: () => dismissRef.current() }
    // The router's own state rides along, so it reads the entry as the page it covers.
    window.history.pushState({ ...window.history.state, sheetKey: sheet.key }, '')
    openSheets.push(sheet)
    return () => {
      openSheets.splice(openSheets.indexOf(sheet), 1)
      // Only while the entry is on top: a navigation pushed above it would be undone.
      if (currentKey() === sheet.key) {
        ownPops++
        window.history.back()
      }
    }
  }, [open])
}
