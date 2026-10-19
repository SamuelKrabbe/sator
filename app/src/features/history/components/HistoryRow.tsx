import { useRef, useState, type ReactNode } from 'react'
import { Box, Flex, IconButton, Menu, Portal, Text } from '@chakra-ui/react'
import { animate, motion, useMotionValue, useReducedMotion, type PanInfo } from 'motion/react'
import type { IconType } from 'react-icons'
import { MdDelete, MdMoreVert, MdPictureAsPdf } from 'react-icons/md'
import { springs } from '@/theme/springs'
import { shouldDismissSwipe } from '../utils/swipe'

const spatial = springs.expressive.spatial.default
const transition = { type: 'spring' as const, stiffness: spatial.stiffness, damping: spatial.damping, mass: spatial.mass }

// Under this many px the row is at rest; a tap never moves it, so anything more is a drag.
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

// Tonal circles, the M3 list-item leading element: a PDF is the thing the seller sent.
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
  /** Muted lines under the headline, in order; empty ones are the caller's to leave out. */
  supporting: string[]
  time: string
  label: string
  moreLabel: string
  removeLabel: string
  actions: HistoryRowAction[]
  onOpen: () => void
  onRemove: () => void
}

// The row takes its text rather than an entry, so a comparison can use the same row later.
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

  // Reduced motion removes at once: no slide, no collapse.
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

  // A mouse drag ends over the button and would click it; a tap leaves the row at rest.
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
            _hover={{ bg: 'surfaceContainer' }}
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
              {/* The glyph is 24px but the hit area is 48: the trigger is the one other control on a row. */}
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
                  {/* Also the keyboard and screen-reader route to what a swipe does. */}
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
