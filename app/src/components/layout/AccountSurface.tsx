import { useRef, useState } from 'react'
import { Box, Popover, Portal, useBreakpointValue } from '@chakra-ui/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BottomSheet } from '@/components/common/BottomSheet'
import { AccountPanel, type AccountPane } from '@/features/auth'
import { FeedbackDialog } from '@/features/feedback'
import { requestInstall, useInstall } from '@/features/install'
import { useLanguage } from '@/i18n'

const ACCOUNT_PARAM = 'account'

const PANES: AccountPane[] = ['root', 'theme', 'language', 'whatsNew']

function useAccountSurface() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const raw = searchParams.get(ACCOUNT_PARAM)
  const isOpen = raw !== null
  const pane: AccountPane = PANES.includes(raw as AccountPane) ? (raw as AccountPane) : 'root'

  // Set only when this surface pushed the pane, which is what tells the root-return
  // whether there is an entry to pop.
  const reachedFromRootRef = useRef(false)

  // Forward pane changes push, or the back button breaks. Only the root-return pops
  // the entry it pushed, rather than adding a third.
  const setPane = (next: AccountPane) => {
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
          { replace: true },
        )
      }
      return
    }

    reachedFromRootRef.current = isOpen && pane === 'root' && next !== 'root'
    setSearchParams((current) => {
      const params = new URLSearchParams(current)
      params.set(ACCOUNT_PARAM, next)
      return params
    })
  }

  const close = () => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current)
      params.delete(ACCOUNT_PARAM)
      return params
    })
  }

  return { isOpen, pane, open: () => setPane('root'), close, setPane }
}

export interface AccountSurfaceProps {
  trigger: React.ReactNode
}

export function AccountSurface({ trigger }: AccountSurfaceProps) {
  const { t } = useLanguage()
  const { isOpen, pane, open, close, setPane } = useAccountSurface()
  const [supportOpen, setSupportOpen] = useState(false)
  const variant = useBreakpointValue({ base: 'drawer', md: 'popover' }, { ssr: false }) ?? 'drawer'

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
      onClose={close}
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
