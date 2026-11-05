import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FooterEntry } from '../types'
import { getAllFooterEntries, replaceFooterEntries } from '../storage'
import { useFooterEntries } from './FooterEntriesContext'
import { FooterEntriesProvider } from './FooterEntriesProvider'

const { getFooterEntriesMock, entitySync } = vi.hoisted(() => ({
    getFooterEntriesMock: vi.fn(),
    entitySync: { entities: [] as readonly string[], onSync: () => {} },
}))

vi.mock('../api', () => ({ getFooterEntries: getFooterEntriesMock }))
// O throttle do useEntitySync tem cobertura própria; aqui só importa qual entidade ele escuta.
vi.mock('@/features/events', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useEntitySync: (entities: readonly string[], onSync: () => void) => {
        entitySync.entities = entities
        entitySync.onSync = onSync
    },
}))

function entry(id: string, position = 0): FooterEntry {
    return { id, position, partner_id: null, name: id, logo_image_id: `img-${id}`, logo_plate: 'light', website_url: null }
}

function Probe() {
    const { entries } = useFooterEntries()
    return <span data-testid="footer_entries">{entries === null ? 'unread' : entries.map((c) => c.id).join(',') || 'none'}</span>
}

function renderProvider() {
    render(<FooterEntriesProvider><Probe /></FooterEntriesProvider>)
    return () => screen.getByTestId('footer_entries').textContent
}

beforeEach(async () => {
    await replaceFooterEntries([])
    getFooterEntriesMock.mockReset()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('FooterEntriesProvider', () => {
    it('shows the cached footer entries, then replaces them with the fetched list and caches it', async () => {
        await replaceFooterEntries([entry('cached')])
        let answer!: (entries: FooterEntry[]) => void
        getFooterEntriesMock.mockReturnValue(new Promise((resolve) => { answer = resolve }))
        const shown = renderProvider()

        await waitFor(() => expect(shown()).toBe('cached'))
        await act(async () => answer([entry('a'), entry('b', 1)]))

        await waitFor(() => expect(shown()).toBe('a,b'))
        expect((await getAllFooterEntries()).map((c) => c.id)).toEqual(['a', 'b'])
    })

    it('keeps the cached footer entries when the fetch fails offline', async () => {
        await replaceFooterEntries([entry('cached')])
        getFooterEntriesMock.mockRejectedValue(new TypeError('Failed to fetch'))
        const shown = renderProvider()

        await waitFor(() => expect(getFooterEntriesMock).toHaveBeenCalled())
        await waitFor(() => expect(shown()).toBe('cached'))
        expect((await getAllFooterEntries()).map((c) => c.id)).toEqual(['cached'])
    })

    it('reads as none when the footer entries were never fetched and the fetch fails', async () => {
        getFooterEntriesMock.mockRejectedValue(new TypeError('Failed to fetch'))
        const shown = renderProvider()
        await waitFor(() => expect(shown()).toBe('none'))
    })

    it('refetches on a footer entries event, emptying the list when staff removed every entry', async () => {
        getFooterEntriesMock.mockResolvedValue([entry('a')])
        const shown = renderProvider()
        await waitFor(() => expect(shown()).toBe('a'))

        expect(entitySync.entities).toEqual(['footer_entries'])
        getFooterEntriesMock.mockResolvedValue([])
        await act(async () => entitySync.onSync())

        await waitFor(() => expect(shown()).toBe('none'))
        expect(await getAllFooterEntries()).toEqual([])
    })
})
