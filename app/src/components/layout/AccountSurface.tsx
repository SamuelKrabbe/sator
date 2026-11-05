import { useEffect, useRef, useState } from 'react'
import { Box, Popover, Portal, useBreakpointValue } from '@chakra-ui/react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BottomSheet } from '@/components/common/BottomSheet'
import { AccountPanel, type AccountPane } from '@/features/auth'
import { FeedbackDialog } from '@/features/feedback'
import { requestInstall, useInstall } from '@/features/install'
import { useLanguage } from '@/i18n'

const ACCOUNT_PARAM = 'account'

const PANES: AccountPane[] = ['root', 'theme', 'language', 'whatsNew']

// Vai no estado do histórico, para um fechar desempilhar exatamente o que esta superfície
// empilhou. A flag base marca uma carga a frio já aberta: desempilhar até ela ainda deixa o param.
interface AccountHistoryState {
  accountDepth: number
  accountBaseOpen: boolean
}

function readHistoryState(state: unknown): AccountHistoryState {
  const value = (typeof state === 'object' && state !== null ? state : {}) as Partial<AccountHistoryState>
  return { accountDepth: value.accountDepth ?? 0, accountBaseOpen: value.accountBaseOpen ?? false }
}

function withoutAccount(current: URLSearchParams) {
  const params = new URLSearchParams(current)
  params.delete(ACCOUNT_PARAM)
  return params
}

// Só o sheet do celular empilha histórico: o voltar do Android o fecha. No desktop o popover
// é um menu e fica fora do histórico; um pop ali concorria com o link clicado para fechá-lo.
function useAccountSurface(stacked: boolean) {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { accountDepth, accountBaseOpen } = readHistoryState(location.state)
  const raw = searchParams.get(ACCOUNT_PARAM)
  const isOpen = raw !== null
  const pane: AccountPane = PANES.includes(raw as AccountPane) ? (raw as AccountPane) : 'root'

  // Definido só quando esta superfície empilhou o painel; é o que diz à volta à raiz
  // se há entrada para desempilhar.
  const reachedFromRootRef = useRef(false)

  // Trocar de painel para a frente empilha, senão o botão voltar quebra. Só a volta à
  // raiz desempilha a entrada que empilhou, em vez de acrescentar uma terceira.
  const setPane = (next: AccountPane) => {
    if (!stacked) {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current)
          params.set(ACCOUNT_PARAM, next)
          return params
        },
        { replace: true },
      )
      return
    }
    const isReturnToRoot = next === 'root' && isOpen && pane !== 'root'
    if (isReturnToRoot) {
      if (reachedFromRootRef.current) {
        reachedFromRootRef.current = false
        navigate(-1)
      } else {
        // Uma carga a frio num painel de detalhe não empilhou nada, então não há o que desempilhar.
        setSearchParams(
          (current) => {
            const params = new URLSearchParams(current)
            params.set(ACCOUNT_PARAM, 'root')
            return params
          },
          { replace: true, state: { accountDepth, accountBaseOpen } },
        )
      }
      return
    }

    reachedFromRootRef.current = isOpen && pane === 'root' && next !== 'root'
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current)
        params.set(ACCOUNT_PARAM, next)
        return params
      },
      {
        state: {
          accountDepth: accountDepth + 1,
          accountBaseOpen: accountDepth === 0 ? isOpen : accountBaseOpen,
        },
      },
    )
  }

  // Um pop chega um tick depois, então um segundo fechar no meio desempilharia a página de baixo.
  const poppingFromKeyRef = useRef<string | null>(null)
  const stripOnArrivalRef = useRef(false)

  // Fechar desempilha o que a superfície empilhou, para o voltar do Android depois sair da
  // página em vez de reabri-la. Carga a frio não empilhou nada: replace, ou fechar sairia do app.
  const close = () => {
    if (!isOpen || poppingFromKeyRef.current === location.key) return
    // O zag dispensa um clique rápido fora um frame atrasado, depois de o link clicado empilhar;
    // a location deste render fica velha e um replace sobrescreveria a página recém-aberta.
    const liveKey = (window.history.state as { key?: string } | null)?.key
    if (liveKey !== undefined && liveKey !== location.key) return
    if (!stacked || accountDepth === 0) {
      setSearchParams(withoutAccount, { replace: true })
      return
    }
    poppingFromKeyRef.current = location.key
    stripOnArrivalRef.current = accountBaseOpen
    reachedFromRootRef.current = false
    navigate(-accountDepth)
  }

  useEffect(() => {
    poppingFromKeyRef.current = null
    if (!stripOnArrivalRef.current || accountDepth !== 0) return
    stripOnArrivalRef.current = false
    setSearchParams(withoutAccount, { replace: true })
  }, [location.key, accountDepth, setSearchParams])

  return { isOpen, pane, open: () => setPane('root'), close, setPane }
}

// No sheet, os links do painel empilham a própria rota, e é isso que o fecha. Desempilhar
// aqui também concorre: o Chromium roda go(-1) depois do push e desfaz o link.
const leaveHistoryToLink = () => {}

export interface AccountSurfaceProps {
  trigger: React.ReactNode
}

export function AccountSurface({ trigger }: AccountSurfaceProps) {
  const { t } = useLanguage()
  const [supportOpen, setSupportOpen] = useState(false)
  const variant = useBreakpointValue({ base: 'drawer', md: 'popover' }, { ssr: false }) ?? 'drawer'
  const { isOpen, pane, open, close, setPane } = useAccountSurface(variant === 'drawer')

  // Roda em onExitComplete, nunca no mesmo tick de close(): o foco saindo conta como clique
  // fora e dispensa a próxima camada antes de ela pintar.
  const afterExitRef = useRef<(() => void) | null>(null)
  const handleOpenSupport = () => {
    afterExitRef.current = () => setSupportOpen(true)
    close()
  }
  // O diálogo de instalação do navegador não é camada nossa e precisa da ativação do toque
  // ainda fresca; só a folha de passos do iOS tem de esperar a saída.
  const { availability } = useInstall()
  const handleInstall = () => {
    if (availability === 'ios') {
      afterExitRef.current = requestInstall
      close()
      return
    }
    requestInstall()
    close()
  }
  const handleSurfaceExitComplete = () => {
    const next = afterExitRef.current
    afterExitRef.current = null
    next?.()
  }

  const panel = (
    <AccountPanel
      pane={pane}
      onPaneChange={setPane}
      onClose={variant === 'popover' ? close : leaveHistoryToLink}
      onOpenSupport={handleOpenSupport}
      onInstall={handleInstall}
    />
  )

  // O asChild repassa o botão real para o focus-restore do Ark achá-lo; uma div em volta
  // não. Ele também junta o onClick, então o gatilho não pode ter o seu.
  const clickableTrigger = (
    <Box onClick={open} display="inline-flex">
      {trigger}
    </Box>
  )

  return (
    <>
      {variant === 'popover' ? (
        <Popover.Root
          open={isOpen}
          onOpenChange={(e) => {
            if (e.open) {
              afterExitRef.current = null
              open()
            } else {
              close()
            }
          }}
          onExitComplete={handleSurfaceExitComplete}
          positioning={{ placement: 'bottom-end' }}
        >
          <Popover.Trigger asChild>{trigger}</Popover.Trigger>
          <Portal>
            <Popover.Positioner>
              <Popover.Content
                width="360px"
                bg="surface"
                borderRadius="surface"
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
          {clickableTrigger}
          {/* O mesmo sheet de todos os outros, então sai dos mesmos jeitos: arrasto, backdrop, Escape. */}
          <BottomSheet
            open={isOpen}
            historyEntry={false}
            onOpenChange={(next) => {
              if (next) {
                afterExitRef.current = null
                open()
              } else {
                close()
              }
            }}
            onExitComplete={handleSurfaceExitComplete}
            title={t('account.title')}
            titleHidden
            fitContent
            bodyProps={{ px: 0, py: 0 }}
          >
            {panel}
          </BottomSheet>
        </>
      )}
      <FeedbackDialog open={supportOpen} onOpenChange={setSupportOpen} />
    </>
  )
}
