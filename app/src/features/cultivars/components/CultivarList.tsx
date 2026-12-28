import { Box, Card, Flex, Grid, Icon, Stack, Text, useBreakpointValue } from '@chakra-ui/react'
import { useState, lazy, type KeyboardEvent, memo, useCallback, useEffect, useMemo, Suspense } from 'react'
import { MdGrass, MdList, MdSearchOff } from "react-icons/md";
import { useLanguage } from '@/i18n'
import { toDisplayFormat } from '@/utils/formatting'
import { type CultivarResponse, useCultivars } from '@/features/cultivars'
import { type StandardWithPms, useStandards } from '@/features/standards'
import { EmptyState, ErrorState, LoadingState, SearchBar } from '@/components/common'
import { density } from '@/theme/density'

// Por caminho: o barrel está no bundle principal, então importá-lo aqui resolvia para
// código já carregado e a divisão nunca acontecia.
const importDetailsModule = () => import('./CultivarDetails')

const CultivarDetails = lazy(() => importDetailsModule().then((m) => ({ default: m.CultivarDetails })))
const CultivarDetailsPane = lazy(() => importDetailsModule().then((m) => ({ default: m.CultivarDetailsPane })))

// Vendedores digitam sem acento no teclado do celular: "marandu" precisa achar "Marandú".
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
    // Lista e detalhe lado a lado (M3 list-detail): numa janela larga, o dialog cobria a
    // lista que o vendedor ainda estava percorrendo.
    const isTwoPane = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false

    const isFiltering = search.trim() !== ''
    const visibleCultivars = useMemo(() => {
        const term = foldForSearch(search.trim())
        if (!term) return cultivars
        return cultivars.filter((cultivar) =>
            foldForSearch(cultivar.name).includes(term)
            || (cultivar.species_label != null && foldForSearch(cultivar.species_label).includes(term)),
        )
    }, [cultivars, search])

    // Aquece o chunk assim que a lista monta, para o primeiro clique num card não travar
    // a animação de abertura do drawer num ida e volta de rede e eval.
    useEffect(() => {
        void importDetailsModule();
    }, [])

    const handleCultivarClick = useCallback((cultivarId: string) => {
        setSelectedCultivarId(cultivarId)
        // No desktop o painel já está à vista; aberto aqui, o dialog surgiria sozinho
        // quando a janela encolhesse.
        if (!isTwoPane) setIsOpen(true)
    }, [isTwoPane])

    // Derivado e não gravado: o painel nunca fica vazio, e uma sincronização que remova a
    // cultivar escolhida cai na primeira da lista.
    const picked = cultivars.find((c) => c.id === selectedCultivarId)
    const paneCultivarId = (picked ?? visibleCultivars[0] ?? cultivars[0])?.id ?? null

    const list = (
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
                <Flex wrap="wrap" justify={isTwoPane ? 'flex-start' : 'center'} gap={3}>
                    {visibleCultivars.map((cultivar) => (
                        <CultivarCard
                            key={cultivar.id}
                            cultivar={cultivar}
                            standards={standards}
                            onSelect={handleCultivarClick}
                            isCurrent={isTwoPane && cultivar.id === paneCultivarId}
                            opensDetails={!isTwoPane}
                        />
                    ))}
                </Flex>
            )}
        </>
    )

    return (
        <>
            <Box maxW="7xl" mx="auto" minH="full">
                {/* Condicionado a cultivarsCount: o provider reusa isLoading/error no fetch de detalhes,
                    então abrir o drawer apagaria a grade inteira. */}
                {error && cultivarsCount === 0 ? (
                    <ErrorState message={t('cultivars.loadFailedBody')} onRetry={refetch} />
                ) : isLoading && cultivarsCount === 0 ? (
                    <LoadingState rows={6} rowHeight={density.row} columns={["100%"]} />
                ) : cultivarsCount === 0 ? (
                    <EmptyState icon={MdGrass} title={t('cultivars.emptyTitle')} description={t('cultivars.emptyBody')} />
                ) : !isTwoPane ? (
                    list
                ) : (
                    <Grid templateColumns={{ lg: 'minmax(0, 1fr) 400px', xl: 'minmax(0, 1fr) 480px' }} gap={6} alignItems="start">
                        <Box minW={0}>{list}</Box>
                        <Suspense fallback={null}>
                            <CultivarDetailsPane selectedCultivarId={paneCultivarId} />
                        </Suspense>
                    </Grid>
                )}
            </Box>

            {!isTwoPane && (
                <Suspense fallback={null}>
                    <CultivarDetails
                        selectedCultivarId={selectedCultivarId}
                        isOpen={isOpen}
                        onOpenChange={setIsOpen}
                    />
                </Suspense>
            )}
        </>
    )
}

interface CultivarCardProps {
    cultivar: CultivarResponse
    standards: StandardWithPms[]
    // O id sobe em vez de uma closure descer: uma arrow por card é uma identidade nova
    // a cada render e anula o memo.
    onSelect: (cultivarId: string) => void
    isCurrent: boolean
    opensDetails: boolean
}

// Nomes de padrão são dados do usuário, nunca passam por t(). Um padrão sem PMS para
// esta cultivar é um estado válido.
function formatStandardPms(value: number | undefined, locale: string): string {
    if (value === undefined) return '—'
    return toDisplayFormat(value, locale, 1, 1)
}

const CultivarCard = memo(function CultivarCard({ cultivar, standards, onSelect, isCurrent, opensDetails }: CultivarCardProps) {
    const { t, locale } = useLanguage();
    const handleClick = useCallback(() => onSelect(cultivar.id), [onSelect, cultivar.id]);
    // div com role=button não tem ativação nativa por teclado; preventDefault no Espaço evita rolar a página.
    const handleKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        onSelect(cultivar.id)
    }, [onSelect, cultivar.id]);

    return (
        <Card.Root
            role="button"
            tabIndex={0}
            aria-current={isCurrent ? 'true' : undefined}
            // Uma coluna no lg: ali o painel de detalhes já leva 400px da janela.
            width={{ base: '100%', md: 'calc(50% - 6px)', lg: '100%', xl: 'calc(50% - 6px)' }}
            borderRadius="surface"
            bg="surface"
            border="1px solid"
            borderColor={isCurrent ? 'primary' : 'border'}
            // Borda grossa em vez de fundo verde, que brigava com o cinza dos blocos. Sombra
            // interna: o card não muda de tamanho e o outline fica livre para o foco.
            boxShadow={isCurrent ? 'inset 0 0 0 1px {colors.primary}' : undefined}
            cursor="pointer"
            transition="all 0.15s ease"
            _hover={{ borderColor: "primary", boxShadow: isCurrent ? undefined : "popover" }}
            _active={{
                transform: "scale(0.98)",
                bg: "border",
            }}
            onClick={handleClick}
            onKeyDown={handleKeyDown}
        >
            <Card.Body p={3}>
                <Stack gap={2}>
                    <Stack direction="row" justify="space-between" alignItems="center" wrap="wrap" columnGap={3} rowGap={1}>
                      <Text textStyle="cardTitle" color="text" translate="no">
                          {cultivar.name}
                      </Text>
                      {opensDetails && (
                          <Stack direction="row" align="center" gap={1} color="primary">
                              <Icon as={MdList} boxSize={density.icon} />
                              <Text textStyle="label">
                                  {t('cultivars.details')}
                              </Text>
                          </Stack>
                      )}
                    </Stack>

                    {standards.length > 0 && (
                        <Stack direction="row" gap={3} wrap="wrap">
                            {standards.map((standard) => (
                                <Box
                                    key={standard.id}
                                    flex="1 1 auto"
                                    minW="80px"
                                    // Não é surfaceContainer simples: no modo escuro ele e `surface` são ambos gray.800,
                                    // e o bloco sumia no card.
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
