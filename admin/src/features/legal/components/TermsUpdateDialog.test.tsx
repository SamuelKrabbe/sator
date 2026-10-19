import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { TermsUpdateDialog } from './TermsUpdateDialog'

it('links both documents and records acceptance only on the agree button', async () => {
    const user = userEvent.setup()
    const onAccept = vi.fn()
    render(<MemoryRouter><TermsUpdateDialog onAccept={onAccept} /></MemoryRouter>)

    const dialog = await screen.findByRole('alertdialog', { name: 'Atualizamos nossos termos' })
    expect(screen.getByRole('button', { name: /Política de Privacidade/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Termos de Uso/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /fechar/i })).not.toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(dialog).toBeInTheDocument()
    expect(onAccept).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Concordo' }))
    expect(onAccept).toHaveBeenCalledOnce()
})
