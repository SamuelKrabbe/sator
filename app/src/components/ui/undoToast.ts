import { toaster } from './toaster-instance'

interface UndoToastOptions {
  title: string
  actionLabel: string
  onUndo: () => void
}

// Um por vez, como snackbars do M3 nunca empilham: um desfazer pendente é substituído.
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

// Uma confirmação curta sem nada a desfazer; ainda ocupa o único slot de snackbar.
export function showSnackbar(title: string): void {
  raise({ title, type: 'info', duration: 4000, closable: true })
}

// A closure de desfazer escreve em estado de hook da rota que a disparou, então não
// faz nada depois que essa rota desmonta.
export function dismissUndoToastOutside(pathname: string): void {
  if (!pending || pending.pathname === pathname) return
  toaster.dismiss(pending.id)
  pending = null
}

/** Dispensa o que ocupa o slot único, desfazer ou simples. */
export function dismissSnackbar(): void {
  if (!pending) return
  toaster.dismiss(pending.id)
  pending = null
}
