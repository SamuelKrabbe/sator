import { useRef, useState, type ReactNode } from 'react'
import { Box, CloseButton, Drawer, HStack, Portal, Text, VStack, useBreakpointValue } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { useSheetDragDismiss } from './useSheetDragDismiss'

interface BottomSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Fires once the close animation has finished and the sheet is gone. */
  onExitComplete?: () => void
  title: ReactNode
  subtitle?: ReactNode
  /** Icon controls for the header's trailing cluster. */
  actions?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** Sheets that pad their own sections pass p={0} and take the gutters back. */
  bodyProps?: Record<string, unknown>
  /** Caps header and body on one column; capping only the body left the title
   * hard left on a wide window while everything under it was centred. */
  contentMaxW?: string
  /** A menu rather than a page: the sheet is as tall as its content, up to the full height. */
  fitContent?: boolean
  /** Keeps the title for screen readers only, for a sheet whose content names itself. */
  titleHidden?: boolean
}

// One shell for every bottom sheet in the app. They drifted apart the moment
// there were two of them — different dismiss controls, different headers — and a
// sheet the user has already learned should not have to be learned again.
//
// The backdrop is now the close button, so it has to be big enough to hit: a
// tenth of the viewport, or the notch plus a gutter where that is taller.
const SHEET_TOP_GAP = 'max(calc(env(safe-area-inset-top) + var(--chakra-spacing-6)), 10dvh)'

// Out by drag, by backdrop tap, or by Escape — no close button. An X beside the
// grabber said the same thing twice and crowded the sheet's own actions; the
// backdrop keeps a single-pointer route for anyone who does not drag.
export function BottomSheet({
  open,
  onOpenChange,
  onExitComplete,
  title,
  subtitle,
  actions,
  children,
  footer,
  bodyProps,
  contentMaxW,
  fitContent = false,
  titleHidden = false,
}: BottomSheetProps) {
  const { t } = useLanguage()
  const [isScrolled, setIsScrolled] = useState(false)
  // Above md this is a centred dialog: drag-to-dismiss is a thumb gesture, and a
  // full-width sheet wastes a desktop window.
  const asDialog = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false

  const dialogW = fitContent ? 'min(480px, 92vw)' : 'min(1100px, 92vw)'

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
      onExitComplete={onExitComplete}
      placement="bottom"
      size="full"
      closeOnEscape={true}
    >
      <Portal>
        <Drawer.Backdrop />
        <Drawer.Positioner
          display={asDialog ? 'flex' : undefined}
          alignItems={asDialog ? 'center' : undefined}
          justifyContent={asDialog ? 'center' : undefined}
          p={asDialog ? 6 : undefined}
        >
          <Drawer.Content
            ref={sheetRef}
            mt={asDialog ? 0 : fitContent ? 'auto' : SHEET_TOP_GAP}
            w={asDialog ? dialogW : undefined}
            maxW={asDialog ? dialogW : undefined}
            h={fitContent ? 'auto' : asDialog ? 'min(820px, 84dvh)' : `calc(100dvh - ${SHEET_TOP_GAP})`}
            maxH={fitContent ? (asDialog ? '84dvh' : `calc(100dvh - ${SHEET_TOP_GAP})`) : undefined}
            pb={asDialog ? undefined : 'env(safe-area-inset-bottom)'}
            pl={asDialog ? undefined : 'env(safe-area-inset-left)'}
            pr={asDialog ? undefined : 'env(safe-area-inset-right)'}
            borderTopRadius="sheet"
            borderBottomRadius={asDialog ? 'sheet' : undefined}
            overflow="hidden"
            {...(asDialog ? {} : dragHandlers)}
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
            {!asDialog && (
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
            )}

            {/* The rule under the title earns its place only once content scrolls
                beneath it — M3's on-scroll app bar. */}
            {titleHidden && !asDialog ? (
              <Drawer.Title srOnly>{title}</Drawer.Title>
            ) : (
              <Drawer.Header
                // Part of the drag zone: nothing here scrolls, and it is the natural grab point.
                touchAction="none"
                pt={asDialog ? 6 : 2}
                pb={6}
                px={6}
                borderBottomWidth="1px"
                borderColor={isScrolled ? 'border' : 'transparent'}
                transition="border-color var(--chakra-durations-quick) var(--chakra-easings-m3Standard)"
                bg="surface"
              >
                <HStack justify="space-between" w="full" align="start" gap={3} maxW={contentMaxW} mx="auto">
                  <VStack align="start" gap={1} minW={0}>
                    <Drawer.Title srOnly={titleHidden}>
                      <Text textStyle="pageTitle" color="text">{title}</Text>
                    </Drawer.Title>
                    {subtitle && <Text textStyle="body" color="muted">{subtitle}</Text>}
                  </VStack>
                  <HStack gap={2} flexShrink={0}>
                    {actions}
                    {/* The dialog has no drag and no backdrop strip to aim at, so it
                        needs the one control a pointer expects. Not CloseTrigger:
                        that slot is positioned absolutely and lands on the actions. */}
                    {asDialog && (
                      <CloseButton
                        size="md"
                        variant="ghost"
                        borderRadius="full"
                        aria-label={t('common.close')}
                        onClick={() => onOpenChange(false)}
                      />
                    )}
                  </HStack>
                </HStack>
              </Drawer.Header>
            )}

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
              <Box maxW={contentMaxW} mx="auto" w="full">
                {children}
              </Box>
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
