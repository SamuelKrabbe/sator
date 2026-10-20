import { expect, it, vi } from 'vitest'
import { render, screen, userEvent, waitFor } from '@/test/utils'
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

// A dialog opened by the action records the focused element as its return target, and
// the closing menu leaves focus on <body>: the trigger must hold it when the action runs.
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
