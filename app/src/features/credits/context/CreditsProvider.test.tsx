import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Credit } from '../types'
import { getAllCredits, replaceCredits } from '../storage'
import { useCredits } from './CreditsContext'
import { CreditsProvider } from './CreditsProvider'

const { getCreditsMock, entitySync } = vi.hoisted(() => ({
    getCreditsMock: vi.fn(),
    entitySync: { entities: [] as readonly string[], onSync: () => {} },
}))

vi.mock('../api', () => ({ getCredits: getCreditsMock }))
// useEntitySync's throttle has its own coverage; here only which entity it listens to.
vi.mock('@/features/events', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useEntitySync: (entities: readonly string[], onSync: () => void) => {
        entitySync.entities = entities
        entitySync.onSync = onSync
    },
}))

function credit(id: string, position = 0): Credit {
    return { id, position, partner_id: null, name: id, logo_image_id: `img-${id}`, logo_plate: 'light', website_url: null }
}

function Probe() {
    const { credits } = useCredits()
    return <span data-testid="credits">{credits === null ? 'unread' : credits.map((c) => c.id).join(',') || 'none'}</span>
}

function renderProvider() {
    render(<CreditsProvider><Probe /></CreditsProvider>)
    return () => screen.getByTestId('credits').textContent
}

beforeEach(async () => {
    await replaceCredits([])
    getCreditsMock.mockReset()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('CreditsProvider', () => {
    it('shows the cached credits, then replaces them with the fetched list and caches it', async () => {
        await replaceCredits([credit('cached')])
        let answer!: (credits: Credit[]) => void
        getCreditsMock.mockReturnValue(new Promise((resolve) => { answer = resolve }))
        const shown = renderProvider()

        await waitFor(() => expect(shown()).toBe('cached'))
        await act(async () => answer([credit('a'), credit('b', 1)]))

        await waitFor(() => expect(shown()).toBe('a,b'))
        expect((await getAllCredits()).map((c) => c.id)).toEqual(['a', 'b'])
    })

    it('keeps the cached credits when the fetch fails offline', async () => {
        await replaceCredits([credit('cached')])
        getCreditsMock.mockRejectedValue(new TypeError('Failed to fetch'))
        const shown = renderProvider()

        await waitFor(() => expect(getCreditsMock).toHaveBeenCalled())
        await waitFor(() => expect(shown()).toBe('cached'))
        expect((await getAllCredits()).map((c) => c.id)).toEqual(['cached'])
    })

    it('reads as none when the credits were never fetched and the fetch fails', async () => {
        getCreditsMock.mockRejectedValue(new TypeError('Failed to fetch'))
        const shown = renderProvider()
        await waitFor(() => expect(shown()).toBe('none'))
    })

    it('refetches on a credits event, emptying the list when staff removed every credit', async () => {
        getCreditsMock.mockResolvedValue([credit('a')])
        const shown = renderProvider()
        await waitFor(() => expect(shown()).toBe('a'))

        expect(entitySync.entities).toEqual(['credits'])
        getCreditsMock.mockResolvedValue([])
        await act(async () => entitySync.onSync())

        await waitFor(() => expect(shown()).toBe('none'))
        expect(await getAllCredits()).toEqual([])
    })
})
