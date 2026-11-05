import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Input } from '@chakra-ui/react'
import { useState } from 'react'
import { fireEvent, render, screen, userEvent, waitFor } from '@/test/utils'
import { FormDialog, type FormDialogProps } from './FormDialog'
import { FormField } from './FormField'
import { useFieldErrors } from './useFieldErrors'

// O jsdom resolve todo breakpoint para base; forçar alcança o ramo a partir de md.
let compactOverride: boolean | undefined

vi.mock('@chakra-ui/react', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@chakra-ui/react')>()
    return {
        ...actual,
        useBreakpointValue: (...args: Parameters<typeof actual.useBreakpointValue>) =>
            compactOverride ?? actual.useBreakpointValue(...args),
    }
})

beforeEach(() => {
    compactOverride = undefined
})

function NameForm(props: Partial<FormDialogProps>) {
    const [name, setName] = useState('')
    const { errorFor, touch, validate } = useFieldErrors({ name: name ? null : 'Campo obrigatório.' })
    return (
        <FormDialog open onClose={() => {}} title="Adicionar parceiro" confirmLabel="Adicionar"
            onSubmit={() => validate()} {...props}>
            <FormField label="Site (opcional)">
                <Input />
            </FormField>
            <FormField label="Nome" errorText={errorFor('name')} required>
                <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => touch('name')} />
            </FormField>
        </FormDialog>
    )
}

describe('FormDialog', () => {
    it('goes full-screen below md: close icon and a text confirm in the bar, no Cancel', async () => {
        const onClose = vi.fn()
        render(<NameForm onClose={onClose} />)
        const dialog = await screen.findByRole('dialog', { name: 'Adicionar parceiro' })
        expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull()
        expect(screen.getByRole('button', { name: 'Adicionar' })).toHaveAttribute('type', 'submit')
        await userEvent.click(screen.getByRole('button', { name: 'Fechar' }))
        expect(onClose).toHaveBeenCalled()
        expect(dialog).toBeInTheDocument()
    })

    it('is a basic dialog with Cancel and a filled confirm from md, and for one-field forms', async () => {
        compactOverride = false
        const onClose = vi.fn()
        const { unmount } = render(<NameForm onClose={onClose} />)
        await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
        expect(onClose).toHaveBeenCalled()
        expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
        unmount()

        compactOverride = true
        render(<NameForm fullScreenBelowMd={false} />)
        expect(await screen.findByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    })

    it('waits for blur to show an error, and focuses the first invalid field on a failed submit', async () => {
        const user = userEvent.setup()
        render(<NameForm />)
        const name = await screen.findByLabelText('Nome')
        await user.click(name)
        expect(name).not.toHaveAttribute('aria-invalid')

        // O user-event ignora no Enter um submitter ligado por `form=`; o Chromium cobre esse caminho.
        await user.click(screen.getByLabelText('Site (opcional)'))
        await user.click(screen.getByRole('button', { name: 'Adicionar' }))
        await waitFor(() => expect(name).toHaveFocus())
        expect(name).toHaveAttribute('aria-invalid', 'true')
        expect(screen.getByText('Campo obrigatório.')).toBeInTheDocument()
    })

    it('blocks a second submit while one is in flight', async () => {
        const onSubmit = vi.fn()
        render(<NameForm isSubmitting onSubmit={onSubmit} />)
        const dialog = await screen.findByRole('dialog')
        const confirm = dialog.querySelector('button[type="submit"]')
        expect(confirm).toBeDisabled()
        fireEvent.submit(dialog.querySelector('form')!)
        expect(onSubmit).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: 'Fechar' })).toBeDisabled()
    })
})
