import { useRef, useState, type ReactNode } from 'react'
import { Box, CloseButton, Drawer, HStack, Portal, Text, VStack, useBreakpointValue } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { useSheetDragDismiss } from './useSheetDragDismiss'
import { useSheetBackDismiss } from './useSheetBackDismiss'

interface BottomSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Dispara quando a animação de fechar termina e o sheet some. */
  onExitComplete?: () => void
  title: ReactNode
  subtitle?: ReactNode
  /** Controles de ícone do grupo à direita do cabeçalho. */
  actions?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** Sheets que fazem o próprio padding passam p={0} e recuperam os gutters. */
  bodyProps?: Record<string, unknown>
  /** Limita cabeçalho e corpo numa coluna; limitar só o corpo deixava o título
   * colado à esquerda numa janela larga, com o resto centralizado. */
  contentMaxW?: string
  /** Um menu, não uma página: o sheet tem a altura do conteúdo, até a tela inteira. */
  fitContent?: boolean
  /** Mantém o título só para leitores de tela, num sheet cujo conteúdo já se nomeia. */
  titleHidden?: boolean
  /** False quando o chamador guarda o sheet na URL (?history, ?account), que já tem
   * sua entrada no histórico; uma segunda fazia o fechar desempilhar só ela. */
  historyEntry?: boolean
}

// Uma casca para todo sheet: duas feitas à mão divergiram na hora. O backdrop é o
// controle de fechar, então ocupa um décimo da viewport ou o notch mais um gutter.
const SHEET_TOP_GAP = 'max(calc(env(safe-area-inset-top) + var(--chakra-spacing-6)), 10dvh)'

// Sai por arrasto, toque no backdrop ou Escape, sem X: ao lado do grabber ele repetia
// isso, e o backdrop mantém um caminho de um ponteiro para quem não arrasta.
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
  historyEntry = true,
}: BottomSheetProps) {
  const { t } = useLanguage()
  const [isScrolled, setIsScrolled] = useState(false)
  // Acima de md vira diálogo centralizado: arrastar para fechar é gesto de polegar, e
  // um sheet de largura total desperdiça uma janela desktop.
  const asDialog = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false

  // Da largura da coluna: mais largo que ela, título e fechar flutuavam longe das bordas.
  const dialogW = `min(${fitContent ? '480px' : (contentMaxW ?? '1100px')}, 92vw)`

  const scrollRef = useRef<HTMLDivElement>(null)
  const { dragY, isDragging, sheetRef, dragHandlers } = useSheetDragDismiss({
    scrollRef,
    isOpen: open,
    onDismiss: () => onOpenChange(false),
  })
  useSheetBackDismiss(open && historyEntry, () => onOpenChange(false))

  return (
    <Drawer.Root
      open={open}
      // Zerado aqui, não num effect: a regra do cabeçalho pertence a este ciclo de
      // abertura, não a uma passada de render.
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
            // Com footer o inset fica nele; o conteúdo o aplicaria duas vezes.
            pb={asDialog || footer ? undefined : 'env(safe-area-inset-bottom)'}
            pl={asDialog ? undefined : 'env(safe-area-inset-left)'}
            pr={asDialog ? undefined : 'env(safe-area-inset-right)'}
            borderTopRadius="sheet"
            borderBottomRadius={asDialog ? 'sheet' : undefined}
            overflow="hidden"
            {...(asDialog ? {} : dragHandlers)}
            style={{
              transform: dragY ? `translate3d(0, ${dragY}px, 0)` : undefined,
              // Sem transição durante o arrasto, senão o sheet atrasa em relação ao dedo; suaviza ao soltar.
              transition: isDragging
                ? 'none'
                : 'transform var(--chakra-durations-standard) var(--chakra-easings-m3EmphasizedDecelerate)',
            }}
          >
            {/* O grabber nomeia o gesto que a faixa do backdrop sugere. touchAction "none":
                onde o navegador pode rolar, ele toma o arrasto e o sheet volta. */}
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
                <Box w="36px" h="4px" borderRadius="full" bg="outline" />
              </Box>
            )}

            {/* A linha sob o título só aparece quando o conteúdo rola por baixo dela, como
                a app bar on-scroll do M3. */}
            {titleHidden && !asDialog ? (
              <Drawer.Title srOnly>{title}</Drawer.Title>
            ) : (
              <Drawer.Header
                // Parte da zona de arrasto: nada aqui rola, e é o ponto natural de pegar.
                touchAction="none"
                pt={asDialog ? 6 : 2}
                pb={6}
                px={6}
                borderBottomWidth="1px"
                borderColor={isScrolled ? 'border' : 'transparent'}
                transition="border-color var(--chakra-durations-quick) var(--chakra-easings-m3Standard)"
                bg="surface"
              >
                <HStack justify="space-between" w="full" align={subtitle ? 'start' : 'center'} gap={3} maxW={contentMaxW} mx="auto">
                  <VStack align="start" gap={1} minW={0}>
                    <Drawer.Title srOnly={titleHidden}>
                      <Text textStyle="pageTitle" color="text">{title}</Text>
                    </Drawer.Title>
                    {subtitle && <Text textStyle="body" color="muted">{subtitle}</Text>}
                  </VStack>
                  <HStack gap={2} flexShrink={0}>
                    {actions}
                    {/* Sem arrasto nem faixa para mirar, um ponteiro precisa disto. Não é
                        CloseTrigger: esse slot tem posição absoluta sobre as ações. */}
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

            {/* Focável para o teclado rolar um corpo sem controles, como os detalhes de uma cultivar. */}
            <Drawer.Body
              ref={scrollRef}
              tabIndex={0}
              _focusVisible={{ outline: '2px solid', outlineColor: 'primary', outlineOffset: '-2px' }}
              px={6}
              py={4}
              bg="surface"
              overflowY="auto"
              // Impede que um arrasto na borda de cima faça a página atrás quicar e limita o
              // navegador a pan vertical.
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
