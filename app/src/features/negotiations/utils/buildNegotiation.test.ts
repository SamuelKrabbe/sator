import { describe, expect, it } from 'vitest'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { FormState, Result } from '@/features/calculator'
import { buildNegotiation, currencyFor, parseEntryArea } from './buildNegotiation'

const NOW = new Date('2026-10-19T14:30:00.000Z')

const form = (overrides: Partial<FormState> = {}): FormState => ({
    ...emptyForm,
    cultivarName: 'Marandu',
    cultivarStandard: 'std-1',
    plantationMethod: 'throw',
    weightPerHectare: '300',
    quantityMode: 'weight',
    ...overrides,
})

const result = (overrides: Partial<Result> = {}): Result => ({
    pureAndViableSeedsPerM2: '100',
    pureAndViableSeedsPerLinearM: '10',
    establishedPlantsPerM2: '80',
    establishedPlantsPerLinearM: '8',
    investmentPerHectare: '375.5',
    pms: '25',
    ...overrides,
})

const entry = (areaHa: number | null, overrides: { form?: Partial<FormState>; result?: Partial<Result> } = {}) => ({
    form: form(overrides.form),
    result: result(overrides.result),
    standardName: 'Podium',
    areaHa,
})

const client = { clientName: '  Ana Souza ', farmName: 'Boa Vista' }

describe('buildNegotiation', () => {
    it('is BRL in Portuguese and USD in English and Spanish', () => {
        expect(currencyFor('pt')).toBe('BRL')
        expect(currencyFor('en')).toBe('USD')
        expect(currencyFor('es')).toBe('USD')

        const built = buildNegotiation({ kind: 'calculation', format: 'pdf', delivery: 'shared', client, language: 'en', entries: [entry(1)] }, NOW)
        expect(built.currency).toBe('USD')
    })

    it('multiplies the area by the weight and by the investment per hectare', () => {
        const built = buildNegotiation({ kind: 'calculation', format: 'pdf', delivery: 'downloaded', client, language: 'pt', entries: [entry(12.5)] }, NOW)

        expect(built.items[0]).toMatchObject({ area_ha: 12.5, volume_kg: 3750, value: 12.5 * 375.5 })
    })

    it('reads a typed weight under the seller language', () => {
        const pt = buildNegotiation({ kind: 'calculation', format: 'pdf', delivery: 'shared', client, language: 'pt', entries: [entry(2, { form: { weightPerHectare: '12,5' } })] }, NOW)
        const en = buildNegotiation({ kind: 'calculation', format: 'pdf', delivery: 'shared', client, language: 'en', entries: [entry(2, { form: { weightPerHectare: '12.5' } })] }, NOW)

        expect(pt.items[0].volume_kg).toBe(25)
        expect(en.items[0].volume_kg).toBe(25)
    })

    it('has no area, no volume and no value when the area is missing or not positive', () => {
        for (const areaHa of [null, 0, -3, Number.NaN]) {
            const built = buildNegotiation({ kind: 'calculation', format: 'pdf', delivery: 'shared', client, language: 'pt', entries: [entry(areaHa)] }, NOW)
            expect(built.items[0]).toMatchObject({ area_ha: null, volume_kg: 0, value: 0 })
        }
    })

    it('never sends a non-finite figure', () => {
        const built = buildNegotiation(
            { kind: 'calculation', format: 'pdf', delivery: 'shared', client, language: 'pt', entries: [entry(5, { form: { weightPerHectare: '' }, result: { investmentPerHectare: '' } })] },
            NOW,
        )

        expect(built.items[0]).toMatchObject({ area_ha: 5, volume_kg: 0, value: 0 })
    })

    it('sends a summary without a client: the text names none', () => {
        const built = buildNegotiation({ kind: 'calculation', format: 'summary', delivery: 'copied', language: 'pt', entries: [entry(4)] }, NOW)

        expect(built).toMatchObject({ format: 'summary', delivery: 'copied', client_name: '', farm_name: '' })
        expect(built.items[0]).toMatchObject({ area_ha: 4, volume_kg: 1200 })
    })

    it('keeps comparison entries in order as positions 0 and 1', () => {
        const a = entry(10, { form: { cultivarName: 'Marandu' } })
        const b = entry(null, { form: { cultivarName: 'Piatã' } })
        const built = buildNegotiation({ kind: 'comparison', format: 'pdf', delivery: 'shared', client, language: 'pt', entries: [a, b] }, NOW)

        expect(built.kind).toBe('comparison')
        expect(built.items.map((item) => [item.position, item.cultivar_name])).toEqual([[0, 'Marandu'], [1, 'Piatã']])
        expect(built.items[1].area_ha).toBeNull()
    })

    it('carries the form and the result on the item, and the client only on the negotiation', () => {
        const built = buildNegotiation({ kind: 'calculation', format: 'pdf', delivery: 'shared', client, language: 'pt', entries: [entry(1)] }, NOW)
        const item = built.items[0]

        expect(item).toMatchObject({
            cultivar_name: 'Marandu',
            standard_ref: 'std-1',
            standard_name: 'Podium',
            plantation_method: 'throw',
            quantity_mode: 'weight',
        })
        expect(item.calculation).toEqual({ form: form(), result: result() })
        expect(JSON.stringify(item)).not.toContain('Ana')
        expect(JSON.stringify(item)).not.toContain('Boa Vista')
        expect(built).toMatchObject({ client_name: 'Ana Souza', farm_name: 'Boa Vista' })
    })

    it('stamps a fresh id and the delivery time', () => {
        const input = { kind: 'calculation', format: 'pdf', delivery: 'shared', client, language: 'pt', entries: [entry(1)] } as const
        const first = buildNegotiation(input, NOW)
        const second = buildNegotiation(input, NOW)

        expect(first.id).toMatch(/^[0-9a-f-]{36}$/)
        expect(first.id).not.toBe(second.id)
        expect(first.delivered_at).toBe('2026-10-19T14:30:00.000Z')
    })

    it('sends exactly the fields the API accepts', () => {
        const built = buildNegotiation({ kind: 'calculation', format: 'pdf', delivery: 'shared', client, language: 'pt', entries: [entry(1)] }, NOW)

        expect(Object.keys(built).sort()).toEqual(
            ['client_name', 'currency', 'delivered_at', 'delivery', 'farm_name', 'format', 'id', 'items', 'kind'],
        )
        expect(Object.keys(built.items[0]).sort()).toEqual(
            ['area_ha', 'calculation', 'cultivar_name', 'plantation_method', 'position', 'quantity_mode', 'standard_name', 'standard_ref', 'value', 'volume_kg'],
        )
    })
})

describe('parseEntryArea', () => {
    it('parses the typed area by language and drops what is not usable', () => {
        expect(parseEntryArea('12,5', 'pt')).toBe(12.5)
        expect(parseEntryArea('12.5', 'en')).toBe(12.5)
        expect(parseEntryArea('', 'pt')).toBeNull()
        expect(parseEntryArea(undefined, 'pt')).toBeNull()
        expect(parseEntryArea('0', 'pt')).toBeNull()
    })
})
