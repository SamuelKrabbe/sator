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
