import { toaster } from './toaster-instance'

interface UndoToastOptions {
  title: string
  actionLabel: string
  onUndo: () => void
}

// One at a time, as M3 snackbars never stack: a pending undo is replaced.
let pending: { id: string; pathname: string } | null = null

function raise(options: Parameters<typeof toaster.create>[0]): void {
  if (pending) toaster.dismiss(pending.id)
  pending = { id: toaster.create(options), pathname: window.location.pathname }
}

export function showUndoToast({ title, actionLabel, onUndo }: UndoToastOptions): void {
  raise({
    title,
    type: 'info',
    duration: 6000,
    closable: true,
    action: { label: actionLabel, onClick: onUndo },
  })
}

// A short confirmation with nothing to undo; it still takes the single snackbar slot.
export function showSnackbar(title: string): void {
  raise({ title, type: 'info', duration: 4000, closable: true })
}

// An undo closure writes into hook state owned by the route that raised it, so it
// does nothing once that route has unmounted.
export function dismissUndoToastOutside(pathname: string): void {
  if (!pending || pending.pathname === pathname) return
  toaster.dismiss(pending.id)
  pending = null
}

// Whatever holds the single slot, undo or plain.
export function dismissSnackbar(): void {
  if (!pending) return
  toaster.dismiss(pending.id)
  pending = null
}
