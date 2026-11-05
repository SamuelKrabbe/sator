import { describe, it, expect, vi } from 'vitest'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { PartnerDialog } from './PartnerDialog'
import type { PartnerResponse } from '@/features/partners'

const PARTNER: PartnerResponse = {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Germano',
    slug: 'germano',
    logo_image_id: '',
    logo_plate: 'light',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
}

describe('PartnerDialog', () => {
    // Um espaço no fim passa na checagem do formulário, mas a regra httpurl da API responde um 400 sem código.
    it('submits the website without the spaces around it', async () => {
        const onSubmit = vi.fn().mockResolvedValue(undefined)
        const user = userEvent.setup()
        render(<PartnerDialog open onClose={vi.fn()} onSubmit={onSubmit} partner={PARTNER} />)

        await user.type(await screen.findByLabelText('Site (opcional)'), '  https://acme.com.br ')
        await user.click(screen.getByRole('button', { name: 'Salvar' }))

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
        expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ website_url: 'https://acme.com.br' }))
    })
})
