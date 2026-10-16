import { expect, it, vi } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { CardActions } from './CardActions'

// Codes are as routine as the card's own destination, so they get a target of their own.
it('renders the secondary shortcut as a button beside the primary one', async () => {
    const onCodes = vi.fn()
    render(
        <CardActions
            primary={{ key: 'brands', label: 'Ver marcas', icon: null, onSelect: () => {} }}
            secondary={{ key: 'codes', label: 'Ver códigos', icon: null, onSelect: onCodes }}
            actions={[]}
        />,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Ver códigos' }))

    expect(onCodes).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Ver marcas' })).toBeInTheDocument()
})
