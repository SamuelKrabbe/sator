import { render, screen, userEvent } from '@/test/utils'
import { AppSelect } from './AppSelect'

it('keeps the sentinel empty item selectable so a filter can return to all', async () => {
    render(
        <AppSelect
            value=""
            onValueChange={() => {}}
            label="Gênero"
            placeholder="Selecione"
            emptyOptionLabel="Todos"
            options={[{ label: 'Brachiaria', value: 'b' }]}
        />,
    )
    await userEvent.click(screen.getByRole('combobox'))
    expect(await screen.findByRole('option', { name: 'Todos' })).toBeInTheDocument()
})

it('keeps the sentinel and the group subheaders on the grouped path too', async () => {
    render(
        <AppSelect
            value=""
            onValueChange={() => {}}
            label="Gênero"
            placeholder="Selecione"
            emptyOptionLabel="Todos"
            groups={[
                { label: 'Tropicais', options: [{ label: 'Brachiaria', value: 'b' }] },
                { label: 'Temperadas', options: [{ label: 'Lolium', value: 'l' }] },
            ]}
        />,
    )
    await userEvent.click(screen.getByRole('combobox'))
    // The sentinel is rendered by a branch of its own on this path, not by the
    // flat map, so the ungrouped test above does not cover it.
    expect(await screen.findByRole('option', { name: 'Todos' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Brachiaria' })).toBeInTheDocument()
    const subheader = screen.getByText('Tropicais')
    expect(subheader).toBeInTheDocument()
    // The uppercase eyebrow carries the label role; a fontSize regression here
    // is what the type migration could plausibly break.
    expect(getComputedStyle(subheader).textTransform).toBe('uppercase')
})
