/* eslint-disable react-refresh/only-export-components -- useAccountSurface is
   consumed by Header's trigger as well as this file's own AccountSurface. */
import { useRef, useState } from 'react'
import { Box, Drawer, Popover, Portal, useBreakpointValue } from '@chakra-ui/react'
import { useSearchParams } from 'react-router-dom'
import { AccountPanel, type AccountPane } from '@/features/auth'
import { FeedbackDialog } from '@/features/feedback'
import { useLanguage } from '@/i18n'

export const ACCOUNT_PARAM = 'account'

const PANES: AccountPane[] = ['root', 'theme', 'language']

export function useAccountSurface() {
  const [searchParams, setSearchParams] = useSearchParams()
  const raw = searchParams.get(ACCOUNT_PARAM)
  const isOpen = raw !== null
  const pane: AccountPane = PANES.includes(raw as AccountPane) ? (raw as AccountPane) : 'root'

  // replace: true on pane changes would break the back button, which is the
  // whole reason the pane lives in the URL.
  const setPane = (next: AccountPane) => {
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

  // The feedback form is a task, not a setting: it leaves the panel rather
  // than nesting a dialog inside a drawer and fighting the focus trap.
  //
  // Opening it can't happen in the same tick as close(): the Drawer/Popover
  // stays mounted through its exit animation, and when that animation ends
  // and it actually unmounts, its outgoing focus reads as an outside
  // interaction to whatever dismissable surface is currently on top — if
  // the dialog is already open by then, that stray signal closes it right
  // back, before it ever paints. Deferring the open to the surface's own
  // onExitComplete (fired once it's actually gone) sidesteps the collision
  // instead of guessing at a delay.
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

  // Popover.Trigger's asChild merges handlers (callAll) rather than
  // overriding them, and it already calls Popover.Root's onOpenChange (wired
  // to open()) on click — an onClick on this child would double-fire open(),
  // pushing two identical history entries and making the first back-button
  // press a no-op. The Drawer branch renders its trigger standalone (no
  // *.Trigger wrapper) so it needs the manual handler.
  const bareTrigger = (
    <Box display="inline-flex">
      {trigger}
    </Box>
  )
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
          onOpenChange={(e) => (e.open ? open() : close())}
          onExitComplete={handleSurfaceExitComplete}
          positioning={{ placement: 'bottom-end' }}
        >
          <Popover.Trigger asChild>{bareTrigger}</Popover.Trigger>
          <Portal>
            <Popover.Positioner>
              <Popover.Content
                width="360px"
                bg="surface"
                borderRadius="2xl"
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
            onOpenChange={(e) => (e.open ? open() : close())}
            onExitComplete={handleSurfaceExitComplete}
            placement="bottom"
          >
            <Portal>
              <Drawer.Backdrop />
              <Drawer.Positioner>
                <Drawer.Content
                  borderTopRadius="4xl"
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
