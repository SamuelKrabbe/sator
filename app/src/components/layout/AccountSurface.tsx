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

  // Set only when the current detail pane was reached by pushing from root
  // within this surface (see the push branch below) — that is what tells the
  // root-return below whether there is an entry to pop.
  const reachedFromRootRef = useRef(false)

  // replace: true on FORWARD pane changes would break the back button, which
  // is the whole reason the pane lives in the URL — those still push. Only
  // the return to root changes: it pops the entry it pushed on the way in
  // (the back arrow, selecting a value, and the hardware back button all end
  // up here), instead of pushing a third entry that the next back press
  // would land on.
  const setPane = (next: AccountPane) => {
    const isReturnToRoot = next === 'root' && isOpen && pane !== 'root'
    if (isReturnToRoot) {
      if (reachedFromRootRef.current) {
        reachedFromRootRef.current = false
        navigate(-1)
      } else {
        // Cold load straight onto a detail pane (e.g. ?account=theme in the
        // address bar): nothing was pushed this session, so there is nothing
        // to pop back to. Replace instead of pushing a redundant entry.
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
  //
  // The flag is also cleared on every open, not just on exit-complete:
  // reopening the surface before the exit settles (or crossing the
  // drawer/popover breakpoint mid-exit, which swaps which branch is even
  // mounted) means onExitComplete for that close may never fire, and an
  // unrelated close later on would otherwise find the flag still set and
  // open the dialog unbidden.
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

  // Popover.Trigger's asChild forwards the real trigger button straight
  // through so Ark's setFinalFocus (called on close, e.g. Escape) can find
  // and focus it — it resolves the element carrying the trigger id, and a
  // wrapping <div> with no tabindex is not that element. asChild merges
  // handlers (callAll) rather than overriding them, and it already calls
  // Popover.Root's onOpenChange (wired to open()) on click, so this relies
  // on the trigger components themselves having no onClick of their own —
  // one would double-fire open(), pushing two identical history entries and
  // making the first back-button press a no-op. The Drawer branch renders
  // its trigger standalone (no *.Trigger wrapper), so it still needs the
  // manual onClick handler below.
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
