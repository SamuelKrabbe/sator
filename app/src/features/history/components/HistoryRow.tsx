import { useRef, useState, type ReactNode } from 'react'
import { Box, Flex, IconButton, Menu, Portal, Text } from '@chakra-ui/react'
import { animate, motion, useMotionValue, useReducedMotion, type PanInfo } from 'motion/react'
import type { IconType } from 'react-icons'
import { MdDelete, MdMoreVert, MdPictureAsPdf } from 'react-icons/md'
import { springs } from '@/theme/springs'
import { shouldDismissSwipe } from '../utils/swipe'

const spatial = springs.expressive.spatial.default
const transition = { type: 'spring' as const, stiffness: spatial.stiffness, damping: spatial.damping, mass: spatial.mass }

// Abaixo disso a linha está em repouso; um toque nunca a move, então mais que isso é arrasto.
const DRAG_SLOP = 2

export interface HistoryRowAction {
  key: string
  label: string
  icon: IconType
  onSelect: () => void
}

interface HistoryAvatarProps {
  kind: 'initial' | 'pdf'
  initial?: string
}

/** Círculos tonais, o elemento inicial do item de lista M3: o PDF é o que o vendedor enviou. */
export function HistoryAvatar({ kind, initial }: HistoryAvatarProps) {
  const isPdf = kind === 'pdf'
  return (
    <Flex
      data-leading={kind}
      aria-hidden="true"
      align="center"
      justify="center"
      boxSize="40px"
      flexShrink={0}
      borderRadius="full"
      bg={isPdf ? 'primaryContainer' : 'surfaceContainer.high'}
      color={isPdf ? 'onPrimaryContainer' : 'text'}
    >
      {isPdf ? <MdPictureAsPdf size={20} /> : <Text textStyle="label">{initial}</Text>}
    </Flex>
  )
}

interface HistoryRowProps {
  leading: ReactNode
  headline: string
  /** Linhas discretas sob o título, em ordem; omitir as vazias cabe a quem chama. */
  supporting: string[]
  time: string
  label: string
  moreLabel: string
  removeLabel: string
  actions: HistoryRowAction[]
  onOpen: () => void
  onRemove: () => void
}

/** Recebe o texto, não uma entrada, para uma comparação poder usar a mesma linha depois. */
export function HistoryRow({
  leading,
  headline,
  supporting,
  time,
  label,
  moreLabel,
  removeLabel,
  actions,
  onOpen,
  onRemove,
}: HistoryRowProps) {
  const reducedMotion = useReducedMotion()
  const x = useMotionValue(0)
  const widthRef = useRef<HTMLDivElement>(null)
  const [leaving, setLeaving] = useState(false)

  // Com movimento reduzido remove na hora: sem deslizar, sem recolher.
  const dismiss = (direction: -1 | 0 | 1) => {
    if (reducedMotion) {
      onRemove()
      return
    }
    const width = widthRef.current?.offsetWidth ?? 0
    if (direction === 0) {
      setLeaving(true)
      return
    }
    void animate(x, direction * width, transition).then(() => setLeaving(true))
  }

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    const width = widthRef.current?.offsetWidth ?? 0
    if (shouldDismissSwipe({ offset: info.offset.x, velocity: info.velocity.x, width })) {
      dismiss(info.offset.x < 0 ? -1 : 1)
      return
    }
    void animate(x, 0, transition)
  }

  // Um arrasto de mouse termina sobre o botão e o clicaria; um toque deixa a linha em repouso.
  const swallowDragClick = (event: React.MouseEvent) => {
    if (Math.abs(x.get()) > DRAG_SLOP) event.stopPropagation()
  }

  return (
    <motion.li
      initial={false}
      animate={leaving ? { height: 0, opacity: 0 } : { height: 'auto', opacity: 1 }}
      transition={transition}
      onAnimationComplete={() => {
        if (leaving) onRemove()
      }}
      style={{ position: 'relative', overflow: 'hidden', listStyle: 'none', pointerEvents: leaving ? 'none' : undefined }}
    >
      <Flex aria-hidden="true" position="absolute" inset={0} align="center" justify="space-between" px={4} bg="dangerContainer" color="onDangerContainer">
        <MdDelete size={24} />
        <MdDelete size={24} />
      </Flex>
      <motion.div
        ref={widthRef}
        drag="x"
        dragDirectionLock
        dragMomentum={false}
        onDragEnd={handleDragEnd}
        onClickCapture={swallowDragClick}
        style={{ x, touchAction: 'pan-y', position: 'relative' }}
      >
        <Flex bg="surface" align="center">
          <Flex
            as="button"
            onClick={onOpen}
            aria-label={label}
            flex="1"
            minW={0}
            minH={12}
            align="center"
            gap={3}
            pl={4}
            py={3}
            textAlign="start"
            cursor="pointer"
            _hover={{ bg: 'surfaceContainer.high' }}
            _focusVisible={{ outline: '2px solid', outlineColor: 'primary', outlineOffset: '-2px' }}
          >
            {leading}
            <Box flex="1" minW={0}>
              <Text textStyle="body" color="text" truncate>
                {headline}
              </Text>
              {supporting.map((line) => (
                <Text key={line} textStyle="bodySm" color="muted" truncate>
                  {line}
                </Text>
              ))}
            </Box>
            <Text textStyle="bodySm" color="muted" flexShrink={0}>
              {time}
            </Text>
          </Flex>
          <Menu.Root positioning={{ placement: 'bottom-end' }}>
            <Menu.Trigger asChild>
              {/* O glifo tem 24px mas a área de toque tem 48: o gatilho é o único outro controle da linha. */}
              <IconButton aria-label={moreLabel} variant="ghost" color="muted" boxSize={12} flexShrink={0} borderRadius="full" mr={1}>
                <MdMoreVert />
              </IconButton>
            </Menu.Trigger>
            <Portal>
              <Menu.Positioner>
                <Menu.Content>
                  {actions.map(({ key, label: actionLabel, icon: Icon, onSelect }) => (
                    <Menu.Item key={key} value={key} onSelect={onSelect} minH={12} gap={3}>
                      <Icon size={20} aria-hidden="true" />
                      {actionLabel}
                    </Menu.Item>
                  ))}
                  {/* Também é o caminho por teclado e leitor de tela para o que o swipe faz. */}
                  <Menu.Item value="remove" onSelect={() => dismiss(0)} minH={12} gap={3} color="danger">
                    <MdDelete size={20} aria-hidden="true" />
                    {removeLabel}
                  </Menu.Item>
                </Menu.Content>
              </Menu.Positioner>
            </Portal>
          </Menu.Root>
        </Flex>
      </motion.div>
    </motion.li>
  )
}
