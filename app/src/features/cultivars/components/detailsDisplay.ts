import type { DictKey } from '@/i18n'
import { type CultivarDetailsResponse, type CultivarUse, type DetailsSource, type RangeKey, type ScaleKey, knownUses } from '@/features/cultivars'
import { formatRange } from './formatRange'

type Translate = (key: DictKey, params?: Record<string, string | number>) => string

export const USE_LABELS: Record<CultivarUse, DictKey> = {
    pastejo: 'cultivars.usePastejo',
    cobertura_solo: 'cultivars.useCoberturaSolo',
    integracao: 'cultivars.useIntegracao',
    feno: 'cultivars.useFeno',
    silagem: 'cultivars.useSilagem',
}

export const SCALE_LABELS: Record<ScaleKey, DictKey> = {
    fertility_requirement: 'cultivars.fertilityRequirement',
    drought_tolerance: 'cultivars.droughtTolerance',
    waterlogging_tolerance: 'cultivars.waterloggingTolerance',
    cold_tolerance: 'cultivars.coldTolerance',
    spittlebug_resistance: 'cultivars.spittlebugResistance',
    ground_cover_speed: 'cultivars.groundCoverSpeed',
    desiccation_ease: 'cultivars.desiccationEase',
    shade_tolerance: 'cultivars.shadeTolerance',
    intercropping_ease: 'cultivars.intercroppingEase',
}

const SCALE_STEP_LABELS: Record<number, DictKey> = {
    1: 'cultivars.scale1',
    2: 'cultivars.scale2',
    3: 'cultivars.scale3',
    4: 'cultivars.scale4',
    5: 'cultivars.scale5',
}

export const RANGES: Record<RangeKey, { label: DictKey; unit: DictKey }> = {
    dm_yield_t_ha_year: { label: 'cultivars.dmYield', unit: 'cultivars.unitDmYield' },
    crude_protein_pct: { label: 'cultivars.crudeProtein', unit: 'cultivars.unitProtein' },
    stocking_rate_ua_ha: { label: 'cultivars.stockingRate', unit: 'cultivars.unitStocking' },
    daily_gain_g: { label: 'cultivars.dailyGain', unit: 'cultivars.unitGain' },
    seeding_rate_kg_spv_ha: { label: 'cultivars.seedingRate', unit: 'cultivars.unitSeeding' },
    target_plants_m2: { label: 'cultivars.targetPlants', unit: 'cultivars.unitPlants' },
    sowing_depth_cm: { label: 'cultivars.sowingDepth', unit: 'cultivars.unitCm' },
}

/** A ordem da sheet. Uma seção ligada a um uso só aparece para cultivar com esse uso. */
export const SECTIONS: { id: string; title: DictKey; use?: CultivarUse; scales?: ScaleKey[]; ranges?: RangeKey[] }[] = [
    {
        id: 'fit',
        title: 'cultivars.fitTitle',
        scales: ['fertility_requirement', 'drought_tolerance', 'waterlogging_tolerance', 'cold_tolerance', 'spittlebug_resistance'],
    },
    {
        id: 'cattle',
        title: 'cultivars.cattleTitle',
        use: 'pastejo',
        ranges: ['dm_yield_t_ha_year', 'crude_protein_pct', 'stocking_rate_ua_ha', 'daily_gain_g'],
    },
    { id: 'soilCover', title: 'cultivars.soilCoverTitle', use: 'cobertura_solo', scales: ['ground_cover_speed', 'desiccation_ease'] },
    { id: 'integration', title: 'cultivars.integrationTitle', use: 'integracao', scales: ['shade_tolerance', 'intercropping_ease'] },
    { id: 'planting', title: 'cultivars.plantingTitle', ranges: ['seeding_rate_kg_spv_ha', 'target_plants_m2', 'sowing_depth_cm'] },
]

/** Um passo fora de 1–5 só pode vir de uma API mais nova; aparece como desconhecido, não limitado. */
export function scaleStep(value: number | null | undefined): number | null {
    return value != null && Number.isInteger(value) && value >= 1 && value <= 5 ? value : null
}

export function scaleStepLabel(value: number | null | undefined, t: Translate): string | null {
    const step = scaleStep(value)
    return step == null ? null : t(SCALE_STEP_LABELS[step])
}

export const hasRange = (details: CultivarDetailsResponse, key: RangeKey) =>
    Boolean(details[key]?.lower?.trim() || details[key]?.upper?.trim())

// Embrapa/Unipasto viram "Embrapa – Pasto Certo" quando têm título; outra referência é o título.
function sourceLabel(source: DetailsSource, t: Translate): string {
    const title = source.title?.trim() || null
    if (source.type === 'other') return title ?? t('cultivars.sourceOther')
    const name = t(source.type === 'embrapa' ? 'cultivars.sourceEmbrapa' : 'cultivars.sourceUnipasto')
    return title ? `${name} – ${title}` : name
}

/**
 * Quem responde por um número, como em "Embrapa recomenda …": a fonte primária. Um registro
 * em cache de antes de `sources` não tem nenhuma.
 */
export function sourceName(details: CultivarDetailsResponse, t: Translate): string {
    const first = details.sources?.[0]
    if (!first) return t('cultivars.sourceOther')
    if (first.type === 'embrapa') return t('cultivars.sourceEmbrapa')
    if (first.type === 'unipasto') return t('cultivars.sourceUnipasto')
    return first.title?.trim() || t('cultivars.sourceOther')
}

/**
 * "Fonte: Embrapa – Pasto Certo, consultado em 10/2026" para uma fonte, "Fontes: A (10/2026); B"
 * para várias; null quando não há o que citar.
 */
export function sourceLine(details: CultivarDetailsResponse, locale: string, t: Translate): string | null {
    const sources = details.sources ?? []
    if (sources.length === 0) return null
    if (sources.length === 1) {
        const source = sourceLabel(sources[0], t)
        const date = monthYear(sources[0].checked_on, locale)
        return date ? t('cultivars.sourceLineChecked', { source, date }) : t('cultivars.sourceLine', { source })
    }
    const items = sources.map((s) => {
        const source = sourceLabel(s, t)
        const date = monthYear(s.checked_on, locale)
        return date ? t('cultivars.sourcesItemChecked', { source, date }) : source
    })
    return t('cultivars.sourcesLine', { sources: items.join('; ') })
}

export interface SourceLink {
    url: string
    label: string
}

/** Um link por endereço web distinto, em ordem de precedência; o resto (javascript:, relativo) cai. */
export function sourceLinks(details: CultivarDetailsResponse, t: Translate): SourceLink[] {
    const seen = new Set<string>()
    const links: SourceLink[] = []
    for (const s of details.sources ?? []) {
        const url = s.url?.trim()
        if (!url || !/^https?:\/\//.test(url) || seen.has(url)) continue
        seen.add(url)
        links.push({
            url,
            label: isPastoCertoLink(url)
                ? t('cultivars.fullRecordPastoCerto')
                : t('cultivars.openReferenceNamed', { source: sourceLabel(s, t) }),
        })
    }
    return links
}

// UTC nas duas pontas: uma data lida em hora local vira o dia anterior a oeste de Greenwich.
function monthYear(iso: string | null | undefined, locale: string): string | null {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
    const date = new Date(`${iso}T00:00:00Z`)
    if (Number.isNaN(date.getTime())) return null
    return new Intl.DateTimeFormat(locale, { month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(date)
}

export const isPastoCertoLink = (url: string | null | undefined) =>
    Boolean(url && /^https:\/\/www\.pastocerto\.com\//.test(url))

const GLANCE_SCALES: ScaleKey[] = ['fertility_requirement', 'drought_tolerance', 'waterlogging_tolerance', 'cold_tolerance', 'spittlebug_resistance']

export interface GlanceRow {
    key: string
    label: string
    value: string | null
}

/**
 * Os poucos fatos que distinguem duas cultivares, compartilhados pela comparação e pelo PDF
 * para os dois dizerem o mesmo. Valor ausente é null, e quem chama decide onde pô-lo.
 */
export function glanceRows(details: CultivarDetailsResponse | null, locale: string, t: Translate): GlanceRow[] {
    const uses = details ? knownUses(details) : []
    const cycle = details?.growth_cycle === 'perene' ? t('cultivars.growthCyclePerennial')
        : details?.growth_cycle === 'anual' ? t('cultivars.growthCycleAnnual') : null
    const seeding = RANGES.seeding_rate_kg_spv_ha
    return [
        { key: 'uses', label: t('cultivars.usesLabel'), value: uses.length ? uses.map((u) => t(USE_LABELS[u])).join(', ') : null },
        { key: 'growth_cycle', label: t('cultivars.growthCycleLabel'), value: cycle },
        ...GLANCE_SCALES.map((key) => ({ key, label: t(SCALE_LABELS[key]), value: scaleStepLabel(details?.[key], t) })),
        {
            key: 'seeding_rate_kg_spv_ha',
            label: t(seeding.label),
            value: formatRange(details?.seeding_rate_kg_spv_ha, t(seeding.unit), locale, t) ?? null,
        },
    ]
}
