import { useState } from 'react'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { AppCombobox } from './AppCombobox'

const GROUPS = [
    { label: 'Brachiaria', options: [{ label: 'Brachiaria brizantha', value: 'brizantha' }, { label: 'Brachiaria ruziziensis', value: 'ruzi' }] },
    { label: 'Panicum', options: [{ label: 'Panicum maximum', value: 'maximum' }] },
]

function Harness({ initial = '', onChange }: { initial?: string; onChange?: (v: string) => void }) {
    const [value, setValue] = useState(initial)
    return (
        <AppCombobox
            label="Espécie"
            placeholder="— Selecionar —"
            emptyOptionLabel="— Selecionar —"
            noMatchText="Nenhuma espécie corresponde."
            groups={GROUPS}
            value={value}
            onValueChange={(v) => { setValue(v); onChange?.(v) }}
        />
    )
}

// O zag ressincroniza o input num callback de frame, então teclas dentro de um frame se perdem no jsdom.
const user = () => userEvent.setup({ delay: 20 })

const input = () => screen.getByRole('combobox', { name: 'Espécie' }) as HTMLInputElement

it('shows the selected label and lists everything, empty option first, when opened', async () => {
    const u = user()
    render(<Harness initial="maximum" />)
    expect(input()).toHaveValue('Panicum maximum')
    await u.click(input())
    expect(await screen.findByRole('option', { name: '— Selecionar —' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Brachiaria brizantha' })).toBeInTheDocument()
    expect(screen.getByText('Panicum')).toBeInTheDocument()
})

it('filters while typing, ignoring case and hiding the empty option', async () => {
    const u = user()
    render(<Harness />)
    await u.click(input())
    await u.type(input(), 'MAXI')
    expect(await screen.findByRole('option', { name: 'Panicum maximum' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Brachiaria brizantha' })).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: '— Selecionar —' })).not.toBeInTheDocument()
    expect(document.querySelector('mark')).toHaveTextContent('maxi')
})

it('lists the whole genus when the typed text matches the group', async () => {
    const u = user()
    render(<Harness />)
    await u.click(input())
    await u.type(input(), 'panic')
    expect(await screen.findByRole('option', { name: 'Panicum maximum' })).toBeInTheDocument()
    await u.clear(input())
    await u.type(input(), 'ruzi')
    expect(await screen.findByRole('option', { name: 'Brachiaria ruziziensis' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Panicum maximum' })).not.toBeInTheDocument()
})

it('says so when nothing matches', async () => {
    const u = user()
    render(<Harness />)
    await u.click(input())
    await u.type(input(), 'zzz')
    expect(await screen.findByText('Nenhuma espécie corresponde.')).toBeInTheDocument()
})

it('reports the picked value and shows its label', async () => {
    const u = user()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await u.click(input())
    await u.type(input(), 'briz')
    await u.click(await screen.findByRole('option', { name: 'Brachiaria brizantha' }))
    expect(onChange).toHaveBeenCalledWith('brizantha')
    await waitFor(() => expect(input()).toHaveValue('Brachiaria brizantha'))
})

it('clears through the empty option and leaves the input empty', async () => {
    const u = user()
    const onChange = vi.fn()
    render(<Harness initial="maximum" onChange={onChange} />)
    await u.click(input())
    await u.click(await screen.findByRole('option', { name: '— Selecionar —' }))
    expect(onChange).toHaveBeenCalledWith('')
    await waitFor(() => expect(input()).toHaveValue(''))
})

it('keeps the value when the typed text is abandoned', async () => {
    const u = user()
    const onChange = vi.fn()
    render(<Harness initial="maximum" onChange={onChange} />)
    await u.click(input())
    await u.clear(input())
    await u.type(input(), 'bra')
    await u.keyboard('{Escape}')
    await u.tab()
    expect(onChange).not.toHaveBeenCalled()
    await waitFor(() => expect(input()).toHaveValue('Panicum maximum'))
})

it('keeps the input empty after picking the empty option with nothing selected', async () => {
    const u = user()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await u.click(input())
    await u.click(await screen.findByRole('option', { name: '— Selecionar —' }))
    expect(onChange).not.toHaveBeenCalled()
    await waitFor(() => expect(input()).toHaveValue(''))
})

it('takes a flat options list and draws no group header for it', async () => {
    const u = user()
    const onChange = vi.fn()
    render(
        <AppCombobox
            label="Parceiro"
            placeholder="—"
            noMatchText="Nada corresponde."
            options={[{ label: 'Basso', value: 'basso' }, { label: 'Germano', value: 'germano' }]}
            value=""
            onValueChange={onChange}
        />,
    )
    await u.click(screen.getByRole('combobox', { name: 'Parceiro' }))
    expect(await screen.findByRole('option', { name: 'Basso' })).toBeInTheDocument()
    expect(document.querySelector('[data-part="item-group-label"]')).toBeNull()
    await u.type(screen.getByRole('combobox', { name: 'Parceiro' }), 'zzz')
    expect(await screen.findByText('Nada corresponde.')).toBeInTheDocument()
    await u.clear(screen.getByRole('combobox', { name: 'Parceiro' }))
    await u.type(screen.getByRole('combobox', { name: 'Parceiro' }), 'germ')
    await u.click(await screen.findByRole('option', { name: 'Germano' }))
    expect(onChange).toHaveBeenCalledWith('germano')
})
