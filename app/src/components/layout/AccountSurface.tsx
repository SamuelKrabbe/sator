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

// Carried in history state, so a close pops exactly what this surface pushed. The base flag
// marks a cold load that arrived open: popping to it still leaves the param to strip.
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

// Only the phone sheet stacks history: Android back closes it. A desktop popover is a menu
// and stays out of history, as an account menu does; a pop there raced the link clicked to dismiss it.
function useAccountSurface(stacked: boolean) {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { accountDepth, accountBaseOpen } = readHistoryState(location.state)
  const raw = searchParams.get(ACCOUNT_PARAM)
  const isOpen = raw !== null
  const pane: AccountPane = PANES.includes(raw as AccountPane) ? (raw as AccountPane) : 'root'

  // Set only when this surface pushed the pane, which is what tells the root-return
  // whether there is an entry to pop.
  const reachedFromRootRef = useRef(false)

  // Forward pane changes push, or the back button breaks. Only the root-return pops
  // the entry it pushed, rather than adding a third.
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
        // A cold load onto a detail pane pushed nothing, so there is nothing to pop.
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

  // A pop lands a tick later, so a second close in between would pop the page beneath too.
  const poppingFromKeyRef = useRef<string | null>(null)
  const stripOnArrivalRef = useRef(false)

  // Closing pops what the surface pushed, so Android back afterwards leaves the page rather
  // than reopening it. A cold load pushed nothing: replace, or close would leave the app.
  const close = () => {
    if (!isOpen || poppingFromKeyRef.current === location.key) return
    // zag dismisses a quick outside click a frame late, after the link it hit has pushed; this
    // render's location is then stale and a replace would overwrite the page just reached.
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

// On the sheet the panel's links push their own route, and that push is what closes it.
// Popping here as well races it: Chromium runs go(-1) after the push and undoes the link.
const leaveHistoryToLink = () => {}

export interface AccountSurfaceProps {
  trigger: React.ReactNode
}

export function AccountSurface({ trigger }: AccountSurfaceProps) {
  const { t } = useLanguage()
  const [supportOpen, setSupportOpen] = useState(false)
  const variant = useBreakpointValue({ base: 'drawer', md: 'popover' }, { ssr: false }) ?? 'drawer'
  const { isOpen, pane, open, close, setPane } = useAccountSurface(variant === 'drawer')

  // Run on onExitComplete, never in the same tick as close(): the outgoing focus reads
  // as an outside click and dismisses the layer opened next before it paints.
  const afterExitRef = useRef<(() => void) | null>(null)
  const handleOpenSupport = () => {
    afterExitRef.current = () => setSupportOpen(true)
    close()
  }
  // The browser's own install dialog is not a layer of ours and needs the tap's
  // activation still fresh; only the iOS steps sheet has to wait for the exit.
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

  // asChild forwards the real button so Ark's focus-restore can find it; a wrapping
  // div cannot. It also merges onClick, so the trigger must not carry its own.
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
          {/* The same sheet as every other one here, so it leaves the same ways: drag, backdrop, Escape. */}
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
