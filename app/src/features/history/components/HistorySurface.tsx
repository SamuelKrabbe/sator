import { Suspense, lazy, useEffect, useState } from 'react'
import { Flex } from '@chakra-ui/react'
import { MdHistory } from 'react-icons/md'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useLanguage } from '@/i18n'
import { NewBadge, useNewBadge } from '@/features/whatsNew'

// By path, never the barrel: the sheet, its motion and its menu stay out of the entry chunk.
const HistorySheet = lazy(() => import('./HistorySheet').then((module) => ({ default: module.HistorySheet })))

const HISTORY_PARAM = 'history'

// The header icon and the sheet it opens, held in ?history so back closes it, as with ?account=.
export function HistorySurface() {
  const { t } = useLanguage()
  const { pathname } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const isOpen = pathname === '/' && searchParams.has(HISTORY_PARAM)
  // Mounted on first open and kept, so the close animation and a running PDF reshare finish.
  const [wasOpened, setWasOpened] = useState(false)
  if (isOpen && !wasOpened) setWasOpened(true)
  const { markUsed } = useNewBadge('history')
  useEffect(() => {
    if (isOpen) markUsed()
  }, [isOpen, markUsed])

  const setOpen = (next: boolean) => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current)
      if (next) params.set(HISTORY_PARAM, '1')
      else params.delete(HISTORY_PARAM)
      return params
    })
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
