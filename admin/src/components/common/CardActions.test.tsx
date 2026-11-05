import { expect, it, vi } from 'vitest'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { CardActions } from './CardActions'

// O destino rotineiro do card ganha alvo próprio; o resto espera no menu.
it('renders the primary shortcut as a button beside the menu', async () => {
    const onAnalytics = vi.fn()
    render(
        <CardActions
            primary={{ key: 'analytics', label: 'Ver acessos do código', icon: null, onSelect: onAnalytics }}
            actions={[{ key: 'edit', label: 'Editar código', icon: null, onSelect: () => {} }]}
        />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Ver acessos do código' }))

    expect(onAnalytics).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Mais ações' })).toBeInTheDocument()
})

// Um diálogo aberto pela ação guarda o elemento focado como retorno, e o menu fechando deixa o
// foco no <body>: o trigger precisa estar com o foco quando a ação roda.
it('runs a menu action with focus back on the trigger', async () => {
    let focused: Element | null = null
    const onEdit = vi.fn(() => { focused = document.activeElement })
    render(<CardActions actions={[{ key: 'edit', label: 'Editar código', icon: null, onSelect: onEdit }]} />)

    const trigger = screen.getByRole('button', { name: 'Mais ações' })
    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Editar código' }))

    await waitFor(() => expect(onEdit).toHaveBeenCalledOnce())
    expect(focused).toBe(trigger)
})
