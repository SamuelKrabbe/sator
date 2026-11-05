import { describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent, waitFor, fireEvent, within } from '@/test/utils'
import { CodeFormDialog } from './CodeFormDialog'
import type { Brand, PartnerBrand, PartnerResponse } from '@/features/partners'

const partners = [
    { id: 'p-vet', name: 'Vetmais', slug: 'vetmais', logo_image_id: '', is_active: true, created_at: '', updated_at: '' },
    { id: 'p-bas', name: 'Basso', slug: 'basso', logo_image_id: '', is_active: true, created_at: '', updated_at: '' },
] as PartnerResponse[]
const brands = [
    { id: 'b-pa', partner_id: 'p-bas', name: 'Ponto Alto' },
    { id: 'b-ns', partner_id: 'p-bas', name: 'Nova Safra' },
] as Brand[]
const existing: PartnerBrand = {
    id: 'c1', partner_id: 'p-vet', brand_id: 'b-pa', code: '4321', is_test: false, active_sessions: 2, created_at: '', updated_at: '',
}

function setup(props: Partial<React.ComponentProps<typeof CodeFormDialog>> = {}) {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
        <CodeFormDialog open code={null} partners={partners} brands={brands} onClose={vi.fn()}
            onSubmit={onSubmit} onSuggestCode={vi.fn().mockResolvedValue('5678')} {...props} />,
    )
    // O seletor de parceiro vem primeiro no diálogo, o de marca em segundo.
    const selects = () => {
        const all = within(screen.getByRole('dialog')).getAllByRole('combobox')
        return { partner: all[0], brand: all[1] }
    }
    return { onSubmit, selects, user: userEvent.setup() }
}

describe('CodeFormDialog', () => {
    it('suggests a code when creating', async () => {
        setup()
        expect(await screen.findByDisplayValue('5678')).toBeInTheDocument()
    })

    // Código dado à loja errada é excluído, então sessões nunca passam de uma loja para outra.
    it('never lets an existing code change seller', async () => {
        const { selects } = setup({ code: existing })
        await screen.findByDisplayValue('4321')
        expect(selects().partner).toBeDisabled()
        expect(selects().brand).not.toBeDisabled()
    })

    it('asks about open sessions only when the code itself changes, and defaults to revoking', async () => {
        const { onSubmit, user } = setup({ code: existing })
        const input = await screen.findByDisplayValue('4321')
        expect(screen.queryByText('Encerrar as sessões abertas deste código')).toBeNull()

        fireEvent.change(input, { target: { value: '9999' } })
        expect(await screen.findByText('Encerrar as sessões abertas deste código')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Salvar' }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ code: '9999', revoke_sessions: true })),
        )
    })

    it('lets an admin fix a typo without signing anyone out', async () => {
        const { onSubmit, user } = setup({ code: existing })
        fireEvent.change(await screen.findByDisplayValue('4321'), { target: { value: '9999' } })
        await user.click(await screen.findByText('Encerrar as sessões abertas deste código'))
        await user.click(screen.getByRole('button', { name: 'Salvar' }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ code: '9999', revoke_sessions: false })),
        )
    })

    it('moves a code to another brand without asking about sessions', async () => {
        const { onSubmit, selects, user } = setup({ code: existing })
        await screen.findByDisplayValue('4321')
        await user.click(selects().brand)
        await user.click(await screen.findByRole('option', { name: 'Nova Safra', hidden: true }))
        await user.click(screen.getByRole('button', { name: 'Salvar' }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith({ partner_id: 'p-vet', brand_id: 'b-ns', code: '4321', is_test: false }),
        )
    })

    it('marks a new code as a test code', async () => {
        const { onSubmit, user } = setup({ defaultPartnerId: 'p-vet', defaultBrandId: 'b-pa' })
        await screen.findByDisplayValue('5678')
        expect(screen.getByText('Fica fora dos relatórios e só entra no aplicativo depois que você liberar um acesso na lista de códigos. Marcar encerra as sessões abertas; excluir o código apaga o que ele registrou.')).toBeInTheDocument()
        await user.click(screen.getByText('Código de teste'))
        await user.click(screen.getByRole('button', { name: 'Adicionar' }))
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ code: '5678', is_test: true })))
    })

    it('opens a test code with the switch on', async () => {
        setup({ code: { ...existing, is_test: true } })
        await screen.findByDisplayValue('4321')
        expect(screen.getByLabelText('Código de teste')).toBeChecked()
    })
})
