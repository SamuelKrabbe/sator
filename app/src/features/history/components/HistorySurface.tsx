import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Flex } from '@chakra-ui/react'
import { MdHistory } from 'react-icons/md'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useLanguage } from '@/i18n'
import { NewBadge, useNewBadge } from '@/features/whatsNew'

// By path, never the barrel: the sheet, its motion and its menu stay out of the entry chunk.
const HistorySheet = lazy(() => import('./HistorySheet').then((module) => ({ default: module.HistorySheet })))

const HISTORY_PARAM = 'history'

// Marks the entry this surface pushed, so a close can pop it instead of pushing a closed one.
const PUSHED_STATE = { historyPushed: true }

function wasPushedHere(state: unknown) {
  return typeof state === 'object' && state !== null && (state as { historyPushed?: unknown }).historyPushed === true
}

// The header icon and the sheet it opens, held in ?history so back closes it, as with ?account=.
export function HistorySurface() {
  const { t } = useLanguage()
  const location = useLocation()
  const { pathname } = location
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isOpen = pathname === '/' && searchParams.has(HISTORY_PARAM)
  // Mounted on first open and kept, so the close animation and a running PDF reshare finish.
  const [wasOpened, setWasOpened] = useState(false)
  if (isOpen && !wasOpened) setWasOpened(true)
  const { markUsed } = useNewBadge('history')
  useEffect(() => {
    if (isOpen) markUsed()
  }, [isOpen, markUsed])

  // A pop lands a tick later, so a second close in between would pop the page beneath too.
  const poppingFromKeyRef = useRef<string | null>(null)
  useEffect(() => {
    poppingFromKeyRef.current = null
  }, [location.key])

  // Closing pops the entry opening pushed, so Android back afterwards leaves the page rather
  // than reopening the sheet. A cold load pushed nothing: replace, or close would leave the app.
  const setOpen = (next: boolean) => {
    if (next === isOpen) return
    if (next) {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current)
          params.set(HISTORY_PARAM, '1')
          return params
        },
        { state: PUSHED_STATE },
      )
      return
    }
    if (poppingFromKeyRef.current === location.key) return
    if (wasPushedHere(location.state)) {
      poppingFromKeyRef.current = location.key
      navigate(-1)
      return
    }
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current)
        params.delete(HISTORY_PARAM)
        return params
      },
      { replace: true },
    )
  }

  if (pathname !== '/') return null

  return (
    <>
      <Flex
        as="button"
        aria-label={t('history.open')}
        onClick={() => setOpen(true)}
        align="center"
        justify="center"
        boxSize="48px"
        flexShrink={0}
        borderRadius="full"
        color="muted"
        cursor="pointer"
        _hover={{ bg: 'surfaceContainer' }}
        position="relative"
      >
        <MdHistory size={24} />
        <NewBadge featureId="history" variant="dot" />
      </Flex>
      {wasOpened && (
        <Suspense fallback={null}>
          <HistorySheet open={isOpen} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  )
}
