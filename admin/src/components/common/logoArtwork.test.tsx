import { describe, it, expect, vi } from 'vitest'
import { render, userEvent } from '@/test/utils'
import { LogoPlateField } from './logoArtwork'

describe('LogoPlateField', () => {
    it('marks the keyboard-focused plate so its ring can show', async () => {
        render(<LogoPlateField name="Acme" url={null} plate="light" onPlateChange={vi.fn()} />)
        await userEvent.tab()
        const focused = document.activeElement as HTMLElement
        expect(focused).toHaveAttribute('type', 'radio')
        const item = focused.closest('[data-part="item"]') as HTMLElement
        expect(item).toHaveAttribute('data-focus-visible')
    })
})
