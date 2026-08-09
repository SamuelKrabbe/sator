import type { ContextType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CultivarResponse } from '@/features/cultivars'
import { CultivarsContext } from '@/features/cultivars/context/CultivarsContext'
import { render, screen } from '@/test/utils'
import { CultivarDetails } from './CultivarDetails'

const { useCultivarsMock } = vi.hoisted(() => ({ useCultivarsMock: vi.fn() }))

vi.mock('@/features/cultivars', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/cultivars')>()
    return { ...actual, useCultivars: useCultivarsMock }
})

function cultivar(): CultivarResponse {
    return {
        id: 'cultivar-1',
        name: 'BRS Piatã',
        created_by: '',
        updated_by: '',
        created_at: '',
        updated_at: '',
        is_brs: false,
        species: null,
        species_genus: null,
        species_label: null,
    }
}

function renderDetailsWith(overrides: Partial<ContextType<typeof CultivarsContext>>) {
    useCultivarsMock.mockReturnValue({
        cultivars: [cultivar()],
        cultivarOptions: [],
        cultivarGroups: [],
        cultivarsCount: 1,
        details: null,
        cultivarId: 'cultivar-1',
        setCultivarId: vi.fn(),
        isLoading: false,
        error: null,
        refetch: vi.fn(),
        ...overrides,
    })
    return render(
        <CultivarDetails selectedCultivarId="cultivar-1" isOpen={true} onOpenChange={vi.fn()} />,
    )
}

beforeEach(() => {
    vi.clearAllMocks()
})

describe('CultivarDetails', () => {
    // The provider reuses isLoading/error for both the cultivar list and the
    // per-cultivar details fetch (CultivarsProvider.tsx:125-147) — this proves
    // the drawer surfaces a failed details fetch instead of silently falling
    // through to the generic "no details" copy, which is what it did before
    // the split moved this branch onto ErrorState.
    it('shows an ErrorState when the details fetch failed, not the raw error text', () => {
        renderDetailsWith({ details: null, isLoading: false, error: new Error('boom') })

        expect(screen.getByText('Verifique sua conexão e tente novamente.')).toBeInTheDocument()
        expect(screen.queryByText(/boom/)).not.toBeInTheDocument()
        // No retry: there is no working single-cultivar refetch in the
        // provider today (refetch only re-syncs the list) — see task report.
        expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
    })

    it('shows the loading skeleton while the selected cultivar is fetching', () => {
        renderDetailsWith({ details: null, isLoading: true, error: null })

        expect(screen.getByRole('status', { name: 'Carregando…' })).toBeInTheDocument()
    })

    // Smoke-checks the split: CultivarDetails now imports the canvas-drawing
    // logic from exportCultivarSpecsImage.ts rather than defining it inline,
    // so this proves that wiring renders the full specs view without error.
    it('renders the full specs view for a loaded cultivar', () => {
        renderDetailsWith({
            details: {
                id: 'details-1',
                cultivar_id: 'cultivar-1',
                growth_form: 'Cespitosa',
                usage: 'Pastejo',
                growth_cycle: 'perene',
                rainfall_min_mm: 800,
                ind_soil_fertility: 15,
                ind_digestibility: 10,
                ind_palatability: 18,
                ind_drought_tolerance: 5,
                ind_cold_tolerance: 12,
                ind_spittlebug_tolerance: 8,
            },
            isLoading: false,
            error: null,
        })

        expect(screen.getByText('Cespitosa')).toBeInTheDocument()
        expect(screen.getByText('Pastejo')).toBeInTheDocument()
        expect(screen.getAllByText('BRS Piatã').length).toBeGreaterThan(0)
    })
})
