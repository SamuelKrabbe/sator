import { describe, it, expect } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { PasswordInput } from './password-input'

describe('PasswordInput', () => {
    it('reaches the visibility toggle from the keyboard', async () => {
        render(<PasswordInput aria-label="Senha" />)
        await userEvent.click(screen.getByLabelText('Senha'))
        await userEvent.tab()
        const toggle = screen.getByRole('button', { name: 'Mostrar senha' })
        expect(toggle).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text')
    })
})
