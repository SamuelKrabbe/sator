import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '@/features/auth/context/AuthContext'
import type { AuthBrandResponse } from '@/features/partners'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { listClients, rememberClient } from '../storage/clientStorage'
import { openLocalDb } from '../storage/localDb'
import { ClientNameField } from './ClientNameField'

// O zag ressincroniza o input num callback de frame, então teclas no mesmo frame se perdem no jsdom.
const TYPING_DELAY_MS = 20

let brandCounter = 0
let brandId = ''

const authValue = () => ({
    brand: { id: brandId } as AuthBrandResponse,
    partner: null,
    isAuthenticated: true,
    isLoading: false,
    setBrand: () => {},
    handleLogout: () => {},
})

function Harness({ onPick }: { onPick?: (s: { clientName: string; farmName: string }) => void }) {
    const [client, setClient] = useState('')
    const [farm, setFarm] = useState('')
    return (
        <AuthContext.Provider value={authValue()}>
            <ClientNameField
                value={client}
                onChange={setClient}
                onPick={(s) => {
                    setFarm(s.farmName)
                    onPick?.(s)
                }}
            />
            <output aria-label="farm">{farm}</output>
        </AuthContext.Provider>
    )
}

beforeEach(async () => {
    // Uma marca nova por caso: as linhas dela são as únicas que o campo pode ler.
    brandCounter += 1
    brandId = `client-field-brand-${brandCounter}`
    await openLocalDb()
    await rememberClient(brandId, 'João Silva', 'Boa Vista')
    await rememberClient(brandId, 'Maria Souza', 'Santa Rita')
})

describe('ClientNameField', () => {
    it('typing filters the suggestions, and picking one fills the farm', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        const onPick = vi.fn()
        render(<Harness onPick={onPick} />)

        await user.type(screen.getByRole('combobox'), 'joao')

        expect(await screen.findByRole('option', { name: /João Silva/ })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: /Maria Souza/ })).not.toBeInTheDocument()

        await user.click(screen.getByRole('option', { name: /João Silva/ }))

        expect(screen.getByRole('combobox')).toHaveValue('João Silva')
        expect(onPick).toHaveBeenCalledWith({ clientName: 'João Silva', farmName: 'Boa Vista' })
        expect(screen.getByLabelText('farm')).toHaveTextContent('Boa Vista')
    })

    it('keeps free text that matches no suggestion', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        const onPick = vi.fn()
        render(<Harness onPick={onPick} />)

        await user.type(screen.getByRole('combobox'), 'Carlos Novo')
        await user.tab()

        expect(screen.getByRole('combobox')).toHaveValue('Carlos Novo')
        expect(onPick).not.toHaveBeenCalled()
    })

    it('the remove button forgets one client without selecting it', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        const onPick = vi.fn()
        render(<Harness onPick={onPick} />)

        await user.type(screen.getByRole('combobox'), 'joao')
        await user.click(await screen.findByRole('button', { name: 'Esquecer João Silva' }))

        await waitFor(async () => {
            expect((await listClients(brandId)).map((c) => c.clientName)).toEqual(['Maria Souza'])
        })
        expect(onPick).not.toHaveBeenCalled()
        expect(screen.getByRole('combobox')).toHaveValue('joao')
    })

    it('another brand sees none of these suggestions', async () => {
        const user = userEvent.setup({ delay: TYPING_DELAY_MS })
        brandId = `someone-else-${brandCounter}`
        // A própria linha é o controle: a lista carregou e mesmo assim não traz nada da primeira marca.
        await rememberClient(brandId, 'João Pereira', 'Três Marias')
        render(<Harness />)

        await user.type(screen.getByRole('combobox'), 'joao')

        expect(await screen.findByRole('option', { name: /João Pereira/ })).toBeInTheDocument()
        expect(screen.getAllByRole('option')).toHaveLength(1)
    })
})
