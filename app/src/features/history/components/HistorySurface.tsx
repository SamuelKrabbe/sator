import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Flex } from '@chakra-ui/react'
import { MdHistory } from 'react-icons/md'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useLanguage } from '@/i18n'
import { NewBadge, useNewBadge } from '@/features/whatsNew'

// Por caminho, nunca pelo barrel: a sheet, sua animação e seu menu ficam fora do chunk de entrada.
const HistorySheet = lazy(() => import('./HistorySheet').then((module) => ({ default: module.HistorySheet })))

const HISTORY_PARAM = 'history'

// Marca a entrada que esta superfície empilhou, para fechar com pop em vez de empilhar uma fechada.
const PUSHED_STATE = { historyPushed: true }

function wasPushedHere(state: unknown) {
  return typeof state === 'object' && state !== null && (state as { historyPushed?: unknown }).historyPushed === true
}

/**
 * O ícone do header e a sheet que ele abre, guardada em ?history para o voltar fechá-la,
 * como ?account=.
 */
export function HistorySurface() {
  const { t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isOpen = searchParams.has(HISTORY_PARAM)
  // Montado na primeira abertura e mantido, para a animação de fechar e um reenvio de PDF terminarem.
  const [wasOpened, setWasOpened] = useState(false)
  if (isOpen && !wasOpened) setWasOpened(true)
  const { markUsed } = useNewBadge('history')
  useEffect(() => {
    if (isOpen) markUsed()
  }, [isOpen, markUsed])

  // O pop chega um tick depois, então um segundo fechamento nesse intervalo
  // desempilharia também a página de baixo.
  const poppingFromKeyRef = useRef<string | null>(null)
  useEffect(() => {
    poppingFromKeyRef.current = null
  }, [location.key])

  // Fechar desempilha a entrada que abrir empilhou, para o voltar do Android sair da página em vez
  // de reabrir a sheet. Um cold load não empilhou nada: substitui, ou fechar sairia do app.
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
        _hover={{ bg: 'surfaceContainer.high' }}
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
