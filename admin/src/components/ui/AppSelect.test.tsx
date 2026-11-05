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
    // Neste caminho o sentinela sai de um ramo próprio, não do map plano, então o teste sem grupos
    // acima não o cobre.
    expect(await screen.findByRole('option', { name: 'Todos' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Brachiaria' })).toBeInTheDocument()
    const subheader = screen.getByText('Tropicais')
    expect(subheader).toBeInTheDocument()
    // O eyebrow em maiúsculas carrega o papel label; uma regressão de fontSize aqui é o que a
    // migração tipográfica poderia quebrar.
    expect(getComputedStyle(subheader).textTransform).toBe('uppercase')
})
