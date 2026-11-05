import { describe, expect, it, vi } from 'vitest'
import { LanguageProvider } from '@/i18n'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { FormSelect } from './FormSelect'

// Os mesmos shims de jsdom de SPVCalculator.test.tsx e CultivarsProvider.test.tsx:
// o Select do Chakra usa APIs de pointer capture que o jsdom não implementa.
if (typeof Element.prototype.scrollTo !== 'function') {
    Element.prototype.scrollTo = vi.fn()
}
if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false
}
if (typeof Element.prototype.setPointerCapture !== 'function') {
    Element.prototype.setPointerCapture = vi.fn()
}
if (typeof Element.prototype.releasePointerCapture !== 'function') {
    Element.prototype.releasePointerCapture = vi.fn()
}
if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}
if (typeof globalThis.IntersectionObserver === 'undefined') {
    globalThis.IntersectionObserver = class {
        root = null
        rootMargin = ''
        thresholds: number[] = []
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
            return []
        }
    } as unknown as typeof IntersectionObserver
}

function renderSelect(ui: React.ReactElement) {
    return render(<LanguageProvider>{ui}</LanguageProvider>)
}

describe('FormSelect', () => {
    it('renders a flat option list unchanged when only `options` is passed', async () => {
        const user = userEvent.setup()
        renderSelect(
            <FormSelect
                label="Cultivar"
                value=""
                options={[
                    { label: 'Marandu', value: 'Marandu' },
                    { label: 'Mombaça', value: 'Mombaça' },
                ]}
                onChange={vi.fn()}
            />,
        )

        await user.click(screen.getByRole('combobox'))

        expect(await screen.findByRole('option', { name: 'Marandu' })).toBeInTheDocument()
        expect(screen.getByRole('option', { name: 'Mombaça' })).toBeInTheDocument()
        expect(screen.queryByText('Brachiaria')).not.toBeInTheDocument()
    })

    it('renders items under their group label when `groups` is passed', async () => {
        const user = userEvent.setup()
        renderSelect(
            <FormSelect
                label="Cultivar"
                value=""
                groups={[
                    { label: 'Brachiaria', options: [{ label: 'Marandu', value: 'Marandu' }] },
                    { label: 'Panicum', options: [{ label: 'Mombaça', value: 'Mombaça' }] },
                ]}
                onChange={vi.fn()}
            />,
        )

        await user.click(screen.getByRole('combobox'))

        expect(await screen.findByRole('option', { name: 'Marandu' })).toBeInTheDocument()
        expect(screen.getByRole('option', { name: 'Mombaça' })).toBeInTheDocument()
        expect(screen.getByText('Brachiaria')).toBeInTheDocument()
        expect(screen.getByText('Panicum')).toBeInTheDocument()
    })

    it('selects a value from within a group and reports it via onChange', async () => {
        const user = userEvent.setup()
        const onChange = vi.fn()
        renderSelect(
            <FormSelect
                label="Cultivar"
                value=""
                groups={[
                    { label: 'Brachiaria', options: [{ label: 'Marandu', value: 'Marandu' }] },
                ]}
                onChange={onChange}
            />,
        )

        await user.click(screen.getByRole('combobox'))
        await user.click(await screen.findByRole('option', { name: 'Marandu' }))

        await waitFor(() => expect(onChange).toHaveBeenCalledWith('Marandu'))
    })
})
