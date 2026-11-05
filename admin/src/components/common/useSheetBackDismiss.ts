import { useEffect, useRef } from 'react'

// Cada sheet aberto tem uma entrada no histórico, para o voltar do Android fechar o do
// topo em vez de sair da página. A chave leva um id por carga: após reload, não é de ninguém.
const loadId = Math.random().toString(36).slice(2)
let nextKey = 0
const openSheets: { key: string; dismiss: () => void }[] = []
// Pops causados por removermos uma entrada; um sheet aberto nesse meio-tempo tem de sobreviver.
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
    // O estado do próprio router vai junto, para ele ler a entrada como a página que ela cobre.
    window.history.pushState({ ...window.history.state, sheetKey: sheet.key }, '')
    openSheets.push(sheet)
    return () => {
      openSheets.splice(openSheets.indexOf(sheet), 1)
      // Só com a entrada no topo: uma navegação empilhada acima seria desfeita.
      if (currentKey() === sheet.key) {
        ownPops++
        window.history.back()
      }
    }
  }, [open])
}
