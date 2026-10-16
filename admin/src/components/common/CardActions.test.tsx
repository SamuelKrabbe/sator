import { expect, it, vi } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { CardActions } from './CardActions'

// The card's routine destination gets a target of its own; the rest wait in the menu.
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
