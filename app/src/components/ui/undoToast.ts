import { toaster } from './toaster-instance'

interface UndoToastOptions {
  title: string
  actionLabel: string
  onUndo: () => void
}

// One at a time, as M3 snackbars never stack: a pending undo is replaced.
let pending: { id: string; pathname: string } | null = null

export function showUndoToast({ title, actionLabel, onUndo }: UndoToastOptions): void {
  if (pending) toaster.dismiss(pending.id)
  const id = toaster.create({
    title,
    type: 'info',
    duration: 6000,
    closable: true,
    action: { label: actionLabel, onClick: onUndo },
  })
  pending = { id, pathname: window.location.pathname }
}

// An undo closure writes into hook state owned by the route that raised it, so it
// does nothing once that route has unmounted.
export function dismissUndoToastOutside(pathname: string): void {
  if (!pending || pending.pathname === pathname) return
  toaster.dismiss(pending.id)
  pending = null
}
