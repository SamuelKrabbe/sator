import { useMemo, useRef, useState } from 'react'
import { Box, Button, CloseButton, Drawer, Flex, HStack, Portal, SimpleGrid, Stack, Text, VStack } from '@chakra-ui/react'
import { MdHelpOutline } from 'react-icons/md'
import { useLanguage } from '@/i18n'
// By path: the hook is shared, the cultivar drawer it was written for is not.
import { useSheetDragDismiss } from '@/features/cultivars/components/useSheetDragDismiss'
import { buildCalculationTrace } from '../utils/calculationTrace'
import type { EntryLabel } from '../utils/entryLabel'
import type { ComparisonEntry } from '@/features/calculator'

interface CalculationTraceProps {
    entries: ComparisonEntry[]
    labels: Record<string, EntryLabel>
}

// The verdict is a sales argument, so the arithmetic behind it has to be
// checkable by hand. A sheet, not an inline disclosure: opened on the page it
// buried the argument it exists to defend.
export function CalculationTrace({ entries, labels }: CalculationTraceProps) {
    const { t, locale } = useLanguage()
    const [isOpen, setIsOpen] = useState(false)
    const [isScrolled, setIsScrolled] = useState(false)
    const bodyRef = useRef<HTMLDivElement>(null)

    const { dragY, isDragging, sheetRef, dragHandlers } = useSheetDragDismiss({
        scrollRef: bodyRef,
        isOpen,
        onDismiss: () => setIsOpen(false),
    })

    const traces = useMemo(
        () => entries.map((entry) => buildCalculationTrace(entry, locale)),
        [entries, locale],
    )

    return (
        <>
            <Button
                variant="outline"
                size="sm"
                alignSelf="flex-start"
                borderRadius="control"
                onClick={() => setIsOpen(true)}
            >
                <MdHelpOutline />
                {t('trace.title')}
            </Button>

            <Drawer.Root
                open={isOpen}
                // Reset here rather than in an effect: the header rule belongs to
                // this open cycle, not to a render pass.
                onOpenChange={(e) => {
                    setIsOpen(e.open)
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
                                transition: isDragging
                                    ? 'none'
                                    : 'transform var(--chakra-durations-standard) var(--chakra-easings-m3EmphasizedDecelerate)',
                            }}
                        >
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

                            <Drawer.Header
                                touchAction="none"
                                pt={2}
                                pb={6}
                                px={6}
                                borderBottomWidth="1px"
                                borderColor={isScrolled ? 'border' : 'transparent'}
                                transition="border-color var(--chakra-durations-quick) var(--chakra-easings-m3Standard)"
                                bg="surface"
                            >
                                <HStack justify="space-between" w="full" align="start">
                                    <VStack align="start" gap={1}>
                                        <Drawer.Title>
                                            <Text textStyle="pageTitle" color="text">{t('trace.title')}</Text>
                                        </Drawer.Title>
                                        <Text textStyle="body" color="muted">{t('trace.subtitle')}</Text>
                                    </VStack>
                                    <Drawer.CloseTrigger asChild>
                                        <CloseButton size="md" variant="ghost" aria-label={t('common.close')} />
                                    </Drawer.CloseTrigger>
                                </HStack>
                            </Drawer.Header>

                            <Drawer.Body
                                ref={bodyRef}
                                px={6}
                                py={4}
                                bg="surface"
                                overflowY="auto"
                                overscrollBehavior="contain"
                                touchAction="pan-y"
                                onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 0)}
                            >
                                <Stack gap={6} maxW="900px" mx="auto" pb={8}>
                                    <Text textStyle="body" color="text">{t('trace.description')}</Text>

                                    <SimpleGrid columns={{ base: 1, md: entries.length > 1 ? 2 : 1 }} gap={4}>
                                        {traces.map((trace, index) => {
                                            const entry = entries[index]
                                            return (
                                                <Stack
                                                    key={trace.entryId}
                                                    data-testid={`trace-${trace.entryId}`}
                                                    gap={4}
                                                    p={4}
                                                    borderRadius="surface"
                                                    borderWidth="1px"
                                                    borderColor="border"
                                                >
                                                    <Text textStyle="cardTitle" color="text" translate="no">
                                                        {labels[entry.id]?.short ?? entry.cultivarName}
                                                    </Text>

                                                    <Stack gap={1}>
                                                        <Text textStyle="label" color="muted">{t('trace.inputsTitle')}</Text>
                                                        {trace.inputs.map((input) => (
                                                            <Flex key={input.labelKey} justify="space-between" gap={3}>
                                                                <Text textStyle="bodySm" color="muted">{t(input.labelKey)}</Text>
                                                                <Text textStyle="bodySm" color="text" fontVariantNumeric="tabular-nums">
                                                                    {input.value}
                                                                </Text>
                                                            </Flex>
                                                        ))}
                                                    </Stack>

                                                    <Stack gap={4}>
                                                        <Text textStyle="label" color="muted">{t('trace.stepsTitle')}</Text>
                                                        {trace.steps.map((step) => (
                                                            <Box key={step.labelKey}>
                                                                <Text textStyle="bodySm" color="text" fontWeight="semibold">
                                                                    {t(step.labelKey)}
                                                                </Text>
                                                                {/* The plain sentence comes before the arithmetic: the
                                                                    formula is the proof, not the explanation. */}
                                                                <Text textStyle="bodySm" color="muted" mb={1}>
                                                                    {t(step.helpKey)}
                                                                </Text>
                                                                <Flex justify="space-between" gap={3} align="baseline">
                                                                    <Text
                                                                        textStyle="bodySm"
                                                                        color="muted"
                                                                        fontVariantNumeric="tabular-nums"
                                                                        translate="no"
                                                                    >
                                                                        {step.expression}
                                                                    </Text>
                                                                    <Text
                                                                        textStyle="bodySm"
                                                                        color="text"
                                                                        fontWeight="semibold"
                                                                        fontVariantNumeric="tabular-nums"
                                                                    >
                                                                        = {step.value}
                                                                    </Text>
                                                                </Flex>
                                                            </Box>
                                                        ))}
                                                    </Stack>
                                                </Stack>
                                            )
                                        })}
                                    </SimpleGrid>

                                    {entries.length > 1 && (
                                        <Stack gap={4}>
                                            <Box>
                                                <Text textStyle="label" color="muted">{t('trace.deltaTitle')}</Text>
                                                <Text textStyle="body" color="text">{t('trace.deltaRule')}</Text>
                                            </Box>
                                            <Box>
                                                <Text textStyle="label" color="muted">{t('trace.verdictTitle')}</Text>
                                                <Text textStyle="body" color="text">{t('trace.verdictRule')}</Text>
                                            </Box>
                                        </Stack>
                                    )}

                                    <Text textStyle="bodySm" color="muted">{t('trace.checkItYourself')}</Text>
                                </Stack>
                            </Drawer.Body>
                        </Drawer.Content>
                    </Drawer.Positioner>
                </Portal>
            </Drawer.Root>
        </>
    )
}
