import { Box, Card, Flex, Icon, Stack, Text } from '@chakra-ui/react'
import { useState, lazy, type KeyboardEvent, memo, useCallback, useEffect, useMemo, Suspense } from 'react'
import { MdGrass, MdList, MdSearchOff } from "react-icons/md";
import { useLanguage } from '@/i18n'
import { toDisplayFormat } from '@/utils/formatting'
import { type CultivarResponse, useCultivars } from '@/features/cultivars'
import { type StandardWithPms, useStandards } from '@/features/standards'
import { EmptyState, ErrorState, LoadingState, SearchBar } from '@/components/common'
import { density } from '@/theme/density'

// By path: the barrel is in the main bundle, so importing it here resolved to code
// already loaded and the split never happened.
const importCultivarDetails = () =>
  import('./CultivarDetails')
  .then(module => ({ default: module.CultivarDetails }));

const CultivarDetails = lazy(importCultivarDetails);

// Sellers type without accents on a phone keyboard: "marandu" must find "Marandú".
function foldForSearch(value: string): string {
    return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

export function CultivarList() {
    const { t } = useLanguage();
    const { cultivars, cultivarsCount, isLoading, error, refetch } = useCultivars();
    const { standards } = useStandards();
    const [selectedCultivarId, setSelectedCultivarId] = useState<string | null>(null)
    const [isOpen, setIsOpen] = useState(false)
    const [search, setSearch] = useState('')

    const isFiltering = search.trim() !== ''
    const visibleCultivars = useMemo(() => {
        const term = foldForSearch(search.trim())
        if (!term) return cultivars
        return cultivars.filter((cultivar) =>
            foldForSearch(cultivar.name).includes(term)
            || (cultivar.species_label != null && foldForSearch(cultivar.species_label).includes(term)),
        )
    }, [cultivars, search])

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
                {/* Gated on cultivarsCount: the provider reuses isLoading/error for the details
                    fetch, so opening the drawer would otherwise blank the whole grid. */}
                {error && cultivarsCount === 0 ? (
                    <ErrorState message={t('cultivars.loadFailedBody')} onRetry={refetch} />
                ) : isLoading && cultivarsCount === 0 ? (
                    <LoadingState rows={6} rowHeight={density.row} columns={["100%"]} />
                ) : cultivarsCount === 0 ? (
                    <EmptyState icon={MdGrass} title={t('cultivars.emptyTitle')} description={t('cultivars.emptyBody')} />
                ) : (
                    <>
                        <Stack gap={3} mb={4}>
                            <SearchBar value={search} onChange={setSearch} placeholder={t('cultivars.searchPlaceholder')} />
                            <Text textStyle="label" color="primary">
                                {isFiltering
                                    ? t('cultivars.countFiltered', { shown: visibleCultivars.length, total: cultivarsCount })
                                    : `${cultivarsCount} ${cultivarsCount === 1 ? t('cultivars.cultivarAvailable') : t('cultivars.cultivarsAvailable')}`}
                            </Text>
                        </Stack>
                        {visibleCultivars.length === 0 ? (
                            <EmptyState icon={MdSearchOff} title={t('cultivars.noMatchTitle')} description={t('cultivars.noMatchBody')} />
                        ) : (
                            <Flex wrap="wrap" justify="center" gap={3}>
                                {visibleCultivars.map((cultivar) => (
                                    <CultivarCard
                                        key={cultivar.id}
                                        cultivar={cultivar}
                                        standards={standards}
                                        onSelect={handleCultivarClick}
                                    />
                                ))}
                            </Flex>
                        )}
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
    // The id goes up instead of a bound closure coming down: a per-card arrow prop is a
    // new identity every render and defeats the memo.
    onSelect: (cultivarId: string) => void
}

// Standard names are user data, never routed through t(). A standard with no PMS
// for this cultivar is a valid state.
function formatStandardPms(value: number | undefined, locale: string): string {
    if (value === undefined) return '—'
    return toDisplayFormat(value, locale, 1, 1)
}

const CultivarCard = memo(function CultivarCard({ cultivar, standards, onSelect }: CultivarCardProps) {
    const { t, locale } = useLanguage();
    const handleClick = useCallback(() => onSelect(cultivar.id), [onSelect, cultivar.id]);
    // A div with role=button gets no native key activation; preventDefault on Space stops the page scrolling.
    const handleKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        onSelect(cultivar.id)
    }, [onSelect, cultivar.id]);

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
            onKeyDown={handleKeyDown}
        >
            <Card.Body p={3}>
                <Stack gap={2}>
                    {/* Title row */}
                    <Stack direction="row" justify="space-between" alignItems="center" wrap="wrap" columnGap={3} rowGap={1}>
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
