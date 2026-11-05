import { useEffect, useRef } from 'react'
import { Box, Popover, Portal, useBreakpointValue } from '@chakra-ui/react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { BottomSheet } from '@/components/common/BottomSheet'
import { AccountPanel, type AccountPane } from '@/features/auth'
import { useLanguage } from '@/i18n'

const ACCOUNT_PARAM = 'account'

const PANES: AccountPane[] = ['root', 'theme', 'language']

// Vai no state do histórico, para o fechamento remover exatamente o que esta superfície empilhou.
// A flag base marca um carregamento a frio que chegou aberto: ao voltar até ele, o param ainda sai.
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

// Só a folha do celular empilha histórico: o voltar do Android a fecha. O popover do desktop é
// menu e fica fora do histórico; um pop ali disputava com o link clicado para fechá-lo.
function useAccountSurface(stacked: boolean) {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { accountDepth, accountBaseOpen } = readHistoryState(location.state)
  const raw = searchParams.get(ACCOUNT_PARAM)
  const isOpen = raw !== null
  const pane: AccountPane = PANES.includes(raw as AccountPane) ? (raw as AccountPane) : 'root'

  // Definido só quando esta superfície empilhou o painel; é o que diz à volta à raiz se há
  // entrada para remover.
  const reachedFromRootRef = useRef(false)

  // Avançar de painel empilha, senão o voltar quebra. Só a volta à raiz remove a entrada que
  // empilhou, em vez de criar uma terceira.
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
        // Um carregamento a frio num painel de detalhe não empilhou nada, então não há o que remover.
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

  // O pop chega um tick depois, então um segundo fechamento nesse meio removeria também a página abaixo.
  const poppingFromKeyRef = useRef<string | null>(null)
  const stripOnArrivalRef = useRef(false)

  // Fechar remove o que a superfície empilhou, para o voltar do Android depois sair da página em
  // vez de reabri-la. Um carregamento a frio não empilhou nada: replace, ou fechar sairia do app.
  const close = () => {
    if (!isOpen || poppingFromKeyRef.current === location.key) return
    // O zag fecha num clique rápido fora um frame atrasado, depois que o link atingido empilhou; a
    // location deste render fica velha e um replace sobrescreveria a página recém-alcançada.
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

// Na folha os links do painel empilham a própria rota, e é isso que a fecha. Dar pop aqui também
// disputa: o Chromium roda o go(-1) depois do push e desfaz o link.
const leaveHistoryToLink = () => {}

export interface AccountSurfaceProps {
  trigger: React.ReactNode
}

export function AccountSurface({ trigger }: AccountSurfaceProps) {
  const { t } = useLanguage()
  const variant = useBreakpointValue({ base: 'drawer', md: 'popover' }, { ssr: false }) ?? 'drawer'
  const { isOpen, pane, open, close, setPane } = useAccountSurface(variant === 'drawer')

  const panel = <AccountPanel pane={pane} onPaneChange={setPane} onClose={variant === 'popover' ? close : leaveHistoryToLink} />

  // asChild repassa o botão real para o focus-restore do Ark achá-lo; um div em volta não deixa.
  // Também mescla o onClick, então o trigger não pode ter o seu.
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
            if (e.open) open()
            else close()
          }}
          positioning={{ placement: 'top-start' }}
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
          {/* A mesma folha de todas as outras daqui, então sai do mesmo jeito: arrasto, backdrop, Escape. */}
          <BottomSheet
            open={isOpen}
            historyEntry={false}
            onOpenChange={(next) => (next ? open() : close())}
            title={t('account.title')}
            titleHidden
            fitContent
            bodyProps={{ px: 0, py: 0 }}
          >
            {panel}
          </BottomSheet>
        </>
      )}
    </>
  )
}
