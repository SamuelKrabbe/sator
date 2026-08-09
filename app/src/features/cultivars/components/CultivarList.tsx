import { Box, Card, Flex, Icon, Stack, Text } from '@chakra-ui/react'
import { useState, lazy, memo, useCallback, useEffect, Suspense } from 'react'
import { MdGrass, MdList } from "react-icons/md";
import { useLanguage } from '@/i18n'
import { toDisplayFormat } from '@/utils/formatting'
import { type CultivarResponse, useCultivars } from '@/features/cultivars'
import { type StandardWithPms, useStandards } from '@/features/standards'
import { EmptyState, ErrorState, LoadingState } from '@/components/common'
import { density } from '@/theme/density'

// By path, not through the feature barrel: the barrel is in the main bundle,
// so importing it here resolved to code already loaded and the split never
// happened.
const importCultivarDetails = () =>
  import('./CultivarDetails')
  .then(module => ({ default: module.CultivarDetails }));

const CultivarDetails = lazy(importCultivarDetails);

export function CultivarList() {
    const { t } = useLanguage();
    const { cultivars, cultivarsCount, isLoading, error, refetch } = useCultivars();
    const { standards } = useStandards();
    const [selectedCultivarId, setSelectedCultivarId] = useState<string | null>(null)
    const [isOpen, setIsOpen] = useState(false)

    // Warm the chunk as soon as the list mounts so the first card click
    // doesn't stall the drawer's open animation on a network+eval round trip.
    useEffect(() => {
        void importCultivarDetails();
    }, [])

    const handleCultivarClick = useCallback((cultivarId: string) => {
        setSelectedCultivarId(cultivarId)
        setIsOpen(true)
    }, [])

    return (
        <>
            <Box maxW="7xl" mx="auto" minH="full">
                {/* Gated on cultivarsCount, not the raw flags: the provider reuses
                    isLoading/error for the per-cultivar details fetch too (see
                    CultivarsProvider.tsx:125-147), so opening the drawer would
                    otherwise blank the whole grid mid-session. */}
                {error && cultivarsCount === 0 ? (
                    <ErrorState message={t('cultivars.loadFailedBody')} onRetry={refetch} />
                ) : isLoading && cultivarsCount === 0 ? (
                    <LoadingState rows={6} rowHeight={density.row} columns={["100%"]} />
                ) : cultivarsCount === 0 ? (
                    <EmptyState icon={MdGrass} title={t('cultivars.emptyTitle')} description={t('cultivars.emptyBody')} />
                ) : (
                    <>
                        <Box mb={4}>
                            <Text textStyle="label" color="primary">
                                {cultivarsCount}{' '}
                                {cultivarsCount === 1 ? t('cultivars.cultivarAvailable') : t('cultivars.cultivarsAvailable')}
                            </Text>
                        </Box>
                        <Flex wrap="wrap" justify="center" gap={3}>
                            {cultivars.map((cultivar) => (
                                <CultivarCard
                                    key={cultivar.id}
                                    cultivar={cultivar}
                                    standards={standards}
                                    onSelect={handleCultivarClick}
                                />
                            ))}
                        </Flex>
                    </>
                )}
            </Box>

                <Suspense fallback={null}>
                    <CultivarDetails
                        selectedCultivarId={selectedCultivarId}
                        isOpen={isOpen}
                        onOpenChange={setIsOpen}
                    />
                </Suspense>
        </>
    )
}

interface CultivarCardProps {
    cultivar: CultivarResponse
    standards: StandardWithPms[]
    // The id goes up rather than a pre-bound closure coming down: a per-card
    // arrow prop is a new identity on every render, which defeats the memo
    // below and re-rendered the whole grid three times per drawer open.
    onSelect: (cultivarId: string) => void
}

// Standard names are user data, never routed through i18n/t() — see
// docs/superpowers/plans/2026-07-26-brand-standards.md's Global Constraints.
// A standard with no recorded PMS for this cultivar is a valid, expected
// state (mirrors the calculator's empty/editable PMS field for the same case).
function formatStandardPms(value: number | undefined, locale: string): string {
    if (value === undefined) return '—'
    return toDisplayFormat(String(value), locale, 1, 1)
}

const CultivarCard = memo(function CultivarCard({ cultivar, standards, onSelect }: CultivarCardProps) {
    const { t, locale } = useLanguage();
    const handleClick = useCallback(() => onSelect(cultivar.id), [onSelect, cultivar.id]);

    return (
        <Card.Root
            role="button"
            tabIndex={0}
            width={{ base: '100%', md: 'calc(50% - 6px)', xl: 'calc(33.333% - 8px)' }}
            borderRadius="surface"
            bg="surface"
            border="1px solid"
            borderColor="border"
            cursor="pointer"
            transition="all 0.15s ease"
            _hover={{ borderColor: "primary", boxShadow: "popover" }}
            _active={{
                transform: "scale(0.98)",
                bg: "border",
            }}
            onClick={handleClick}
        >
            <Card.Body p={3}>
                <Stack gap={2}>
                    {/* Title row */}
                    <Stack direction="row" justify="space-between" alignItems="center">
                      <Text textStyle="cardTitle" color="text" translate="no">
                          {cultivar.name}
                      </Text>
                      <Stack direction="row" align="center" gap={1} color="primary">
                          <Icon as={MdList} boxSize={density.icon} />
                          <Text textStyle="label">
                              {t('cultivars.details')}
                          </Text>
                      </Stack>
                    </Stack>

                    {/* Stats */}
                    {standards.length > 0 && (
                        <Stack direction="row" gap={3} wrap="wrap">
                            {standards.map((standard) => (
                                <Box
                                    key={standard.id}
                                    flex="1 1 auto"
                                    minW="80px"
                                    // Not plain surfaceContainer: in dark mode it and `surface`
                                    // are both gray.800, so the tile vanished into the card.
                                    bg="surfaceContainer.high"
                                    border="1px solid"
                                    borderColor="border"
                                    p={2}
                                    borderRadius="control"
                                >
                                    <Text textStyle="label" color="muted" mb={1} translate="no">
                                        {standard.name}
                                    </Text>
                                    <Text textStyle="metric" color="text">
                                        {formatStandardPms(standard.pms[cultivar.id], locale)}
                                    </Text>
                                </Box>
                            ))}
                        </Stack>
                    )}
                </Stack>
            </Card.Body>
        </Card.Root>
    )
})
