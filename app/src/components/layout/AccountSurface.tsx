import { useRef, useState } from 'react'
import { Box, Drawer, Popover, Portal, useBreakpointValue } from '@chakra-ui/react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AccountPanel, type AccountPane } from '@/features/auth'
import { FeedbackDialog } from '@/features/feedback'
import { useLanguage } from '@/i18n'

const ACCOUNT_PARAM = 'account'

const PANES: AccountPane[] = ['root', 'theme', 'language']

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

  // Opened on onExitComplete, never in the same tick as close(): the outgoing
  // focus reads as an outside click and dismisses the dialog before it paints.
  const pendingSupportOpenRef = useRef(false)
  const handleOpenSupport = () => {
    pendingSupportOpenRef.current = true
    close()
  }
  const handleSurfaceExitComplete = () => {
    if (pendingSupportOpenRef.current) {
      pendingSupportOpenRef.current = false
      setSupportOpen(true)
    }
  }

  const panel = (
    <AccountPanel pane={pane} onPaneChange={setPane} onClose={close} onOpenSupport={handleOpenSupport} />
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
              pendingSupportOpenRef.current = false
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
          <Drawer.Root
            open={isOpen}
            onOpenChange={(e) => {
              if (e.open) {
                pendingSupportOpenRef.current = false
                open()
              } else {
                close()
              }
            }}
            onExitComplete={handleSurfaceExitComplete}
            placement="bottom"
          >
            <Portal>
              <Drawer.Backdrop />
              <Drawer.Positioner>
                <Drawer.Content
                  borderTopRadius="sheet"
                  bg="surface"
                  pb="env(safe-area-inset-bottom)"
                  maxH="calc(100dvh - max(env(safe-area-inset-top), 16px))"
                  overflowY="auto"
                >
                  <Drawer.Title srOnly>{t('account.title')}</Drawer.Title>
                  {panel}
                </Drawer.Content>
              </Drawer.Positioner>
            </Portal>
          </Drawer.Root>
        </>
      )}
      <FeedbackDialog open={supportOpen} onOpenChange={setSupportOpen} />
    </>
  )
}
