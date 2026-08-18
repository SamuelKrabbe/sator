import { useRef, useState, type ReactNode } from 'react'
import { Box, CloseButton, Drawer, HStack, Portal, Text, VStack } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { useSheetDragDismiss } from './useSheetDragDismiss'

interface BottomSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  subtitle?: ReactNode
  /** Icon controls for the header's trailing cluster. The close button follows them. */
  actions?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** Sheets that pad their own sections pass p={0} and take the gutters back. */
  bodyProps?: Record<string, unknown>
}

// One shell for every bottom sheet in the app. They drifted apart the moment
// there were two of them — different dismiss controls, different headers — and a
// sheet the user has already learned should not have to be learned again.
//
// Three ways out on purpose: drag the handle, tap the backdrop, press the close
// button. The gesture is the fast path for someone who knows it; the button is
// what makes the sheet usable for someone who does not, and gestures must never
// be the only route to an action. Escape covers the keyboard.
export function BottomSheet({
  open,
  onOpenChange,
  title,
  subtitle,
  actions,
  children,
  footer,
  bodyProps,
}: BottomSheetProps) {
  const { t } = useLanguage()
  const [isScrolled, setIsScrolled] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)
  const { dragY, isDragging, sheetRef, dragHandlers } = useSheetDragDismiss({
    scrollRef,
    isOpen: open,
    onDismiss: () => onOpenChange(false),
  })

  return (
    <Drawer.Root
      open={open}
      // Reset here rather than in an effect: the header rule belongs to this open
      // cycle, not to a render pass.
      onOpenChange={(e) => {
        onOpenChange(e.open)
        if (!e.open) setIsScrolled(false)
      }}
      placement="bottom"
      size="full"
      closeOnEscape={true}
    >
      <Portal>
        <Drawer.Backdrop />
        <Drawer.Positioner>
          <Drawer.Content
            ref={sheetRef}
            mt="max(env(safe-area-inset-top), 16px)"
            h="calc(100dvh - max(env(safe-area-inset-top), 16px))"
            pb="env(safe-area-inset-bottom)"
            pl="env(safe-area-inset-left)"
            pr="env(safe-area-inset-right)"
            borderTopRadius="sheet"
            overflow="hidden"
            {...dragHandlers}
            style={{
              transform: dragY ? `translate3d(0, ${dragY}px, 0)` : undefined,
              // No transition while dragging or the sheet lags the finger; it eases on release.
              transition: isDragging
                ? 'none'
                : 'transform var(--chakra-durations-standard) var(--chakra-easings-m3EmphasizedDecelerate)',
            }}
          >
            {/* The strip of backdrop above the sheet is what makes it read as a
                sheet and not a page, but on its own it is just a dark band. The
                grabber names the gesture that band implies.

                touchAction "none" is what makes that gesture actually work on a
                phone: anywhere the browser is allowed to scroll, it can claim a
                drag mid-gesture and cancel the pointer, which looked like the
                sheet twitching and snapping back. */}
            <Box
              pt={2}
              pb={1}
              bg="surface"
              flexShrink={0}
              display="flex"
              justifyContent="center"
              touchAction="none"
            >
              <Box w="36px" h="4px" borderRadius="full" bg="border" />
            </Box>

            {/* The rule under the title earns its place only once content scrolls
                beneath it — M3's on-scroll app bar. */}
            <Drawer.Header
              // Part of the drag zone: nothing here scrolls, and it is the natural grab point.
              touchAction="none"
              pt={2}
              pb={6}
              px={6}
              borderBottomWidth="1px"
              borderColor={isScrolled ? 'border' : 'transparent'}
              transition="border-color var(--chakra-durations-quick) var(--chakra-easings-m3Standard)"
              bg="surface"
            >
              <HStack justify="space-between" w="full" align="start" gap={3}>
                <VStack align="start" gap={1} minW={0}>
                  <Drawer.Title>
                    <Text textStyle="pageTitle" color="text">{title}</Text>
                  </Drawer.Title>
                  {subtitle && <Text textStyle="body" color="muted">{subtitle}</Text>}
                </VStack>
                {/* Close last, so the trailing cluster reads "what this sheet does,
                    then how to leave it" and sits in the same place in every sheet. */}
                <HStack gap={2} flexShrink={0}>
                  {actions}
                  <Drawer.CloseTrigger asChild>
                    <CloseButton
                      size="md"
                      variant="ghost"
                      borderRadius="full"
                      aria-label={t('common.close')}
                    />
                  </Drawer.CloseTrigger>
                </HStack>
              </HStack>
            </Drawer.Header>

            <Drawer.Body
              ref={scrollRef}
              px={6}
              py={4}
              bg="surface"
              overflowY="auto"
              // Keeps a top-edge drag from bouncing the page behind the sheet, and limits
              // the browser to a vertical pan.
              overscrollBehavior="contain"
              touchAction="pan-y"
              onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 0)}
              {...bodyProps}
            >
              {children}
            </Drawer.Body>

            {footer && (
              <Drawer.Footer
                px={6}
                py={3}
                pb="calc(env(safe-area-inset-bottom) + 0.75rem)"
                borderTopWidth="1px"
                borderColor="border"
                bg="surface"
              >
                {footer}
              </Drawer.Footer>
            )}
          </Drawer.Content>
        </Drawer.Positioner>
      </Portal>
    </Drawer.Root>
  )
}
