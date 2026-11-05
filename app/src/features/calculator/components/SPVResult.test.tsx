import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FormState, Result } from '@/features/calculator'
import type { CultivarDetailsResponse } from '@/features/cultivars'
import { render, screen, userEvent } from '@/test/utils'
import { SPVResult } from './SPVResult'

// O diálogo de PDF puxa providers e o jsPDF; não é o que este arquivo cobre.
vi.mock('./GeneratePDFDialog', () => ({ GeneratePdfDialog: () => <button type="button">PDF</button> }))

const { recordNegotiation } = vi.hoisted(() => ({ recordNegotiation: vi.fn() }))
vi.mock('@/features/negotiations/hooks/useRecordNegotiation', () => ({ useRecordNegotiation: () => recordNegotiation }))

function formState(): FormState {
    return {
        cultivarName: 'Any',
        cultivarStandard: 'other',
        customPMS: '25',
        plantationMethod: 'throw',
        plantationLineSpacing: '',
        purityPoint: '99',
        viability: '90',
        germination: '85',
        weightPerHectare: '15',
        pricePerKg: '25',
        quantityMode: 'weight',
        plantTarget: '',
    }
}

function result(overrides: Partial<Result> = {}): Result {
    return {
        pureAndViableSeedsPerM2: '100',
        pureAndViableSeedsPerLinearM: '10',
        establishedPlantsPerM2: '80',
        establishedPlantsPerLinearM: '8',
        investmentPerHectare: '375',
        pms: '25',
        ...overrides,
    }
}

// A área agora fica na calculadora; isto faz o papel dela.
function WithArea({ r, weightPerHectare, form = formState(), details }: { r: Result; weightPerHectare: string; form?: FormState; details?: CultivarDetailsResponse }) {
    const [areaInput, setAreaInput] = useState('')
    return (
        <SPVResult
            result={r}
            formState={form}
            weightPerHectare={weightPerHectare}
            areaInput={areaInput}
            onAreaChange={setAreaInput}
            standards={[]}
            onAddToComparison={vi.fn()}
            isComparisonFull={false}
            details={details}
        />
    )
}

function renderResult(r: Result, weightPerHectare = '15', form?: FormState, details?: CultivarDetailsResponse) {
    return render(<WithArea r={r} weightPerHectare={weightPerHectare} form={form} details={details} />)
}

describe('SPVResult', () => {
    // Strings calculadas são formatadas em JS, então um ponto com três decimais é fração.
    it('reads calculated values with a dot decimal, never as thousands', () => {
        renderResult(result({ pureAndViableSeedsPerM2: '1.234', investmentPerHectare: '1.234' }))

        expect(screen.getByText('1,2')).toBeInTheDocument()
        expect(screen.getByText('R$ 1,23')).toBeInTheDocument()
    })

    it('shows a small total of seed weight instead of rounding it to zero', async () => {
        renderResult(result())
        const user = userEvent.setup()

        await user.type(screen.getByRole('textbox'), '0,01')

        expect(await screen.findByText('0,15 kg')).toBeInTheDocument()
        expect(screen.queryByText('0 kg')).not.toBeInTheDocument()
    })

    it('keeps a large total in whole kilograms', async () => {
        renderResult(result())
        const user = userEvent.setup()

        await user.type(screen.getByRole('textbox'), '100,5')

        expect(await screen.findByText('1.508 kg')).toBeInTheDocument()
    })

    it('leads with the required quantity in target mode', () => {
        const form: FormState = { ...formState(), quantityMode: 'target', plantTarget: '30', weightPerHectare: '80,1' }
        renderResult(result(), '80,1', form)

        const line = screen.getByText('Quantidade necessária: 80,1 kg/ha')
        // Antes da primeira linha de métrica, para a resposta ser lida primeiro.
        const firstMetric = screen.getByText('Sementes puras viáveis / m²')
        expect(line.compareDocumentPosition(firstMetric) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('prints no required-quantity line in kg/ha mode', () => {
        renderResult(result())

        expect(screen.queryByText(/Quantidade necessária/)).not.toBeInTheDocument()
    })

    it('shares the target and the required quantity in target mode', async () => {
        const share = vi.fn(async () => {})
        Object.defineProperty(navigator, 'share', { value: share, configurable: true })
        const form: FormState = { ...formState(), quantityMode: 'target', plantTarget: '30', weightPerHectare: '80,1' }
        renderResult(result(), '80,1', form)
        const user = userEvent.setup()

        await user.click(screen.getByRole('button', { name: 'Enviar resumo' }))

        const [{ text }] = share.mock.calls[0] as unknown as [{ text: string }]
        expect(text).toContain('Meta: 30 plantas / m²')
        expect(text).toContain('Quantidade necessária: 80,1 kg/ha')
        Reflect.deleteProperty(navigator, 'share')
    })

    it('puts the labelled summary before the PDF, the primary action last', () => {
        renderResult(result(), '80,1', formState())

        const summary = screen.getByRole('button', { name: 'Enviar resumo' })
        const pdf = screen.getByRole('button', { name: 'PDF' })
        expect(summary.compareDocumentPosition(pdf) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    describe('share', () => {
        afterEach(() => {
            Reflect.deleteProperty(navigator, 'share')
        })

        it('hands the summary to the share sheet from the click itself', async () => {
            const share = vi.fn(async () => {})
            Object.defineProperty(navigator, 'share', { value: share, configurable: true })
            renderResult(result())
            const user = userEvent.setup()

            await user.click(screen.getByRole('button', { name: 'Enviar resumo' }))

            expect(share).toHaveBeenCalledOnce()
            const [{ text }] = share.mock.calls[0] as unknown as [{ text: string }]
            expect(text).toContain('Cultivar: Any')
            expect(text).toContain('Padrão: Outro')
            expect(text).not.toContain('Total de sementes')
        })

        it('records a shared summary as a negotiation, and a dismissed one not at all', async () => {
            recordNegotiation.mockClear()
            const share = vi.fn(async () => {})
            Object.defineProperty(navigator, 'share', { value: share, configurable: true })
            renderResult(result())
            const user = userEvent.setup()

            await user.type(screen.getByRole('textbox'), '10')
            await user.click(screen.getByRole('button', { name: 'Enviar resumo' }))

            await vi.waitFor(() => expect(recordNegotiation).toHaveBeenCalledOnce())
            expect(recordNegotiation).toHaveBeenCalledWith(expect.objectContaining({
                kind: 'calculation',
                format: 'summary',
                delivery: 'shared',
                entries: [expect.objectContaining({ standardName: 'Outro', areaHa: 10 })],
            }))

            share.mockRejectedValueOnce(new DOMException('dismissed', 'AbortError'))
            await user.click(screen.getByRole('button', { name: 'Enviar resumo' }))
            await new Promise((resolve) => setTimeout(resolve, 0))
            expect(recordNegotiation).toHaveBeenCalledOnce()
        })

        it('includes the area totals once an area is typed', async () => {
            const share = vi.fn(async () => {})
            Object.defineProperty(navigator, 'share', { value: share, configurable: true })
            renderResult(result())
            const user = userEvent.setup()

            await user.type(screen.getByRole('textbox'), '10')
            await user.click(screen.getByRole('button', { name: 'Enviar resumo' }))

            const [{ text }] = share.mock.calls[0] as unknown as [{ text: string }]
            expect(text).toContain('Total de sementes: 150 kg')
        })
    })
})

describe('SPVResult published seeding rate', () => {
    const details: CultivarDetailsResponse = {
        id: 'd',
        cultivar_id: 'c',
        sources: [{ type: 'embrapa', title: null, url: null, checked_on: null }],
        seeding_rate_kg_spv_ha: { lower: '3', upper: '4' },
    }

    // 15 kg/ha com 99% de pureza e 90% de viabilidade dão 13,4 kg de semente pura viável.
    it('sets the weight in pure viable seed beside the published rate', () => {
        renderResult(result(), '15', formState(), details)

        expect(screen.getByText('13,4 kg SPV/ha')).toBeInTheDocument()
        expect(screen.getByText('Embrapa recomenda 3 a 4 kg SPV/ha')).toBeInTheDocument()
    })

    it('shows no check for a cultivar without a published rate', () => {
        renderResult(result(), '15', formState(), { ...details, seeding_rate_kg_spv_ha: null })

        expect(screen.queryByText(/kg SPV\/ha/)).not.toBeInTheDocument()
    })
})
