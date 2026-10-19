import { describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { FilterChips } from './FilterChips'

const none = { brandId: '', partnerId: '', state: '', client: '' }

describe('FilterChips', () => {
    it('renders nothing without filters', () => {
        render(<FilterChips filters={none} brands={[]} partners={[]} onRemove={vi.fn()} />)
        expect(screen.queryByRole('group', { name: 'Filtros ativos' })).not.toBeInTheDocument()
    })

    it('names a brand, falls back for a removed partner and removes a chip on click', async () => {
        const onRemove = vi.fn()
        const user = userEvent.setup()
        render(
            <FilterChips
                filters={{ ...none, brandId: 'b1', partnerId: 'gone', state: 'MT' }}
                brands={[{ id: 'b1', name: 'Alfa' }]}
                partners={[]}
                onRemove={onRemove}
            />,
        )
        expect(screen.getByText('Marca: Alfa')).toBeInTheDocument()
        expect(screen.getByText('Parceiro: Parceiro removido')).toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: 'Remover filtro UF: MT' }))
        expect(onRemove).toHaveBeenCalledWith('state')
    })

    it('offers the client anonymisation only when a handler is given', async () => {
        const onAnonymizeClient = vi.fn()
        const user = userEvent.setup()
        const { rerender } = render(<FilterChips filters={{ ...none, client: 'Ana' }} brands={[]} partners={[]} onRemove={vi.fn()} />)
        expect(screen.queryByRole('button', { name: 'Anonimizar todas deste cliente' })).not.toBeInTheDocument()
        rerender(<FilterChips filters={{ ...none, client: 'Ana' }} brands={[]} partners={[]} onRemove={vi.fn()} onAnonymizeClient={onAnonymizeClient} />)
        await user.click(screen.getByRole('button', { name: 'Anonimizar todas deste cliente' }))
        expect(onAnonymizeClient).toHaveBeenCalled()
    })
})
