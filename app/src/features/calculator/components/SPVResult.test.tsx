import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FormState, Result } from '@/features/calculator'
import { render, screen, userEvent } from '@/test/utils'
import { SPVResult } from './SPVResult'

// The PDF dialog pulls in providers and jsPDF; it is not what this file covers.
vi.mock('./GeneratePDFDialog', () => ({ GeneratePdfDialog: () => null }))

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

// The area lives in the calculator now; this stands in for it.
function WithArea({ r, weightPerHectare }: { r: Result; weightPerHectare: string }) {
    const [areaInput, setAreaInput] = useState('')
    return (
        <SPVResult
            result={r}
            formState={formState()}
            weightPerHectare={weightPerHectare}
            areaInput={areaInput}
            onAreaChange={setAreaInput}
            standards={[]}
            onAddToComparison={vi.fn()}
            isComparisonFull={false}
        />
    )
}

function renderResult(r: Result, weightPerHectare = '15') {
    return render(<WithArea r={r} weightPerHectare={weightPerHectare} />)
}

describe('SPVResult', () => {
    // Calculated strings are JS-formatted, so a three-decimal dot is a fraction.
    it('reads calculated values with a dot decimal, never as thousands', () => {
        renderResult(result({ pureAndViableSeedsPerM2: '1.234', investmentPerHectare: '1.234' }))

        expect(screen.getByText('1,2')).toBeInTheDocument()
        expect(screen.getByText('R$ 1,23')).toBeInTheDocument()
    })

    it('shows a small total of seed weight instead of rounding it to zero', async () => {
        renderResult(result())
        const user = userEvent.setup()

        await user.type(screen.getByRole('textbox'), '0,01')

        expect(await screen.findByText('0,15 Kg')).toBeInTheDocument()
        expect(screen.queryByText('0 Kg')).not.toBeInTheDocument()
    })

    it('keeps a large total in whole kilograms', async () => {
        renderResult(result())
        const user = userEvent.setup()

        await user.type(screen.getByRole('textbox'), '100,5')

        expect(await screen.findByText('1.508 Kg')).toBeInTheDocument()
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

            await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

            expect(share).toHaveBeenCalledOnce()
            const [{ text }] = share.mock.calls[0] as unknown as [{ text: string }]
            expect(text).toContain('Cultivar: Any')
            expect(text).toContain('Padrão: Outro')
            expect(text).not.toContain('Sementes totais')
        })

        it('includes the area totals once an area is typed', async () => {
            const share = vi.fn(async () => {})
            Object.defineProperty(navigator, 'share', { value: share, configurable: true })
            renderResult(result())
            const user = userEvent.setup()

            await user.type(screen.getByRole('textbox'), '10')
            await user.click(screen.getByRole('button', { name: 'Compartilhar' }))

            const [{ text }] = share.mock.calls[0] as unknown as [{ text: string }]
            expect(text).toContain('Sementes totais: 150 Kg')
        })
    })
})
