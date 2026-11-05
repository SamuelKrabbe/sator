/* eslint-disable react-refresh/only-export-components -- o provider, os dois
   hooks e PageActions são uma unidade; separá-los criaria três superfícies
   públicas para um mecanismo só. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { HStack, useBreakpointValue } from '@chakra-ui/react'
import type { DictKey } from '@/i18n'

export const PAGE_ACTIONS_SLOT_ID = 'page-actions-slot'

interface PageHeaderContextValue {
  titleKey: DictKey | null
  setTitleKey: (key: DictKey | null) => void
  /** A lista pai de uma página de registro: para lá vai a seta de voltar da app bar no celular. */
  backTo: string | null
  setBackTo: (path: string | null) => void
  // Uma flag aqui torna estrutural o "um overlay aberto por vez": controlar por instância deixava
  // dois painéis absolutos empilhados na mesma linha sem vencedor.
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
  // Só limpa se este id ainda for dono do slot aberto, para um unmount tardio não fechar o
  // overlay que assumiu.
  const closeOverlay = useCallback(
    (id: string) => setOpenOverlayId((current) => (current === id ? null : current)),
    [],
  )

  // Toda página roteada consome isto, então um literal sem memo re-renderizava a página inteira
  // a cada overlay aberto.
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

/** Consumido pelo HeaderActionOverlay (exclusão mútua) e pelo Header (para pôr `inert` no nome do
    app e no avatar enquanto um painel cobre a barra). */
export function useHeaderOverlay() {
  const { openOverlayId, openOverlay, closeOverlay } = usePageHeaderContext()
  return { openOverlayId, openOverlay, closeOverlay }
}

/** Uma DictKey é string, então é dependência estável de effect. As ações são JSX e não são, por
    isso viajam por portal. */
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

/** A partir de md, toolbar acima do conteúdo, como no Cloud Console, com criar no fim. Abaixo de
    md a app bar de 52px as mostra como ícones, o formato M3 de celular. */
export function PageActions({ children }: { children: React.ReactNode }) {
  const inToolbar = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false
  const [slot, setSlot] = useState<HTMLElement | null>(null)

  // O slot não está no DOM no primeiro render da página, então resolve num effect: uma
  // sincronização única com o DOM, não um loop de estado derivado.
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
