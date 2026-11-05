import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { CultivarGroup } from '@/features/cultivars'
import { act, render, screen, userEvent, waitFor } from '@/test/utils'
import { CultivarCombobox } from './CultivarCombobox'

const groups: CultivarGroup[] = [
    {
        label: 'Brachiaria',
        options: [
            { label: 'Braquiária Marandu', value: 'Braquiária Marandu' },
            { label: 'BRS Piatã', value: 'BRS Piatã' },
        ],
    },
    { label: 'Panicum', options: [{ label: 'Mombaça', value: 'Mombaça' }] },
]

// O zag ressincroniza o input num callback de frame, então teclas dentro de um frame se perdem no jsdom.
const TYPING_DELAY_MS = 20

function Harness({ initial = '', onChange, errorText, recentNames }: { initial?: string; onChange?: (name: string) => void; errorText?: string; recentNames?: string[] }) {
    const [value, setValue] = useState(initial)
    return (
        <form>
            <CultivarCombobox
                label="Cultivar"
                value={value}
                groups={groups}
                errorText={errorText}
                recentNames={recentNames}
                onChange={(name) => {
                    setValue(name)
                    onChange?.(name)
                }}
            />
            <input aria-label="next" />
        </form>
    )
}

describe('CultivarCombobox', () => {
    it('names the chevron after the field, not zag\'s English default', () => {
        render(<Harness />)

        expect(screen.getByRole('button', { name: 'Cultivar' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Toggle suggestions' })).not.toBeInTheDocument()
    })

    it('shows the selected cultivar in the input', () => {
        render(<Harness initial="BRS Piatã" />)

        expect(screen.getByRole('combobox')).toHaveValue('BRS Piatã')
    })

    it('typing filters to matching items under their group label, ignoring accents', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        render(<Harness />)

        await user.type(screen.getByRole('combobox'), 'braquiaria')

        expect(await screen.findByRole('option', { name: 'Braquiária Marandu' })).toBeInTheDocument()
        expect(screen.getByText('Brachiaria')).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Mombaça' })).not.toBeInTheDocument()
        expect(screen.queryByText('Panicum')).not.toBeInTheDocument()
    })

    it('marks the typed part of each label', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        render(<Harness />)

        await user.type(screen.getByRole('combobox'), 'pia')

        const option = await screen.findByRole('option', { name: 'BRS Piatã' })
        expect(option.querySelector('mark')).toHaveTextContent('Pia')
    })

    it('says so when nothing matches', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        render(<Harness />)

        await user.type(screen.getByRole('combobox'), 'zzz')

        expect(await screen.findByText('Nenhuma cultivar encontrada')).toBeInTheDocument()
    })

    // Lista vazia antes do primeiro load não é "nenhum resultado": o vendedor desistiria do app.
    it('says it is loading, not that nothing matched, while the list is still on its way', async () => {
        const user = userEvent.setup()
        render(<CultivarCombobox label="Cultivar" value="" groups={[]} loading onChange={vi.fn()} />)

        await user.click(screen.getByRole('combobox'))

        expect(await screen.findByText('Carregando cultivares…')).toBeInTheDocument()
        expect(screen.queryByText('Nenhuma cultivar encontrada')).not.toBeInTheDocument()
    })

    it('choosing an item calls onChange with its name and shows it', async () => {
        const onChange = vi.fn()
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        render(<Harness onChange={onChange} />)

        await user.click(screen.getByRole('combobox'))
        await user.click(await screen.findByRole('option', { name: 'Mombaça' }))

        expect(onChange).toHaveBeenCalledWith('Mombaça')
        await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue('Mombaça'))
    })

    it('blurring with unmatched text restores the selected cultivar', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        render(<Harness initial="BRS Piatã" />)
        const input = screen.getByRole('combobox')

        await user.clear(input)
        await user.type(input, 'zzz')
        await user.click(screen.getByLabelText('next'))

        await waitFor(() => expect(input).toHaveValue('BRS Piatã'))
    })

    it('does not open the list when focused programmatically', async () => {
        render(<Harness />)

        act(() => screen.getByRole('combobox').focus())
        await act(async () => { await new Promise((r) => setTimeout(r, 50)) })

        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
        expect(screen.queryByRole('option')).not.toBeInTheDocument()
    })

    it('follows the value when it changes from outside, as a clear or an undo does', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        function Outside() {
            const [value, setValue] = useState('BRS Piatã')
            return (
                <>
                    <button type="button" onClick={() => setValue('')}>clear</button>
                    <button type="button" onClick={() => setValue('Mombaça')}>load</button>
                    <CultivarCombobox label="Cultivar" value={value} groups={groups} onChange={setValue} />
                </>
            )
        }
        render(<Outside />)
        const input = screen.getByRole('combobox')
        expect(input).toHaveValue('BRS Piatã')

        await user.click(screen.getByRole('button', { name: 'clear' }))
        await waitFor(() => expect(input).toHaveValue(''))

        await user.click(screen.getByRole('button', { name: 'load' }))
        await waitFor(() => expect(input).toHaveValue('Mombaça'))
    })

    it('shows the error text and flags the input invalid', () => {
        render(<Harness errorText="Campo obrigatório." />)

        expect(screen.getByText('Campo obrigatório.')).toBeInTheDocument()
        expect(screen.getByRole('combobox')).toHaveAttribute('aria-invalid', 'true')
    })

    describe('recent cultivars', () => {
        it('lists "Recentes" first only while the query is empty', async () => {
            const user = userEvent.setup({ delay: TYPING_DELAY_MS })
            render(<Harness recentNames={['Mombaça']} />)

            await user.click(screen.getByRole('combobox'))

            const labels = (await screen.findAllByText(/^(Recentes|Brachiaria|Panicum)$/)).map((el) => el.textContent)
            expect(labels).toEqual(['Recentes', 'Brachiaria'])
            expect(screen.getAllByRole('option', { name: 'Mombaça' })).toHaveLength(1)
        })

        it('returns the recents to their species groups once the user types', async () => {
            const user = userEvent.setup({ delay: TYPING_DELAY_MS })
            render(<Harness recentNames={['Mombaça']} />)

            await user.type(screen.getByRole('combobox'), 'mom')

            expect(await screen.findByRole('option', { name: 'Mombaça' })).toBeInTheDocument()
            expect(screen.getByText('Panicum')).toBeInTheDocument()
            expect(screen.queryByText('Recentes')).not.toBeInTheDocument()
        })
    })
})
