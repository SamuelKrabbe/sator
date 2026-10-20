import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { ApiError } from '@/lib/api'
import type { QueuedFeedback } from '@/features/feedback'
import { FeedbackSyncProvider } from './FeedbackSyncProvider'

const { getQueuedMock, removeQueuedMock, sendMock, authState } = vi.hoisted(() => ({
    authState: { brand: { id: 'brand-a' } as { id: string } | null },
    getQueuedMock: vi.fn(),
    removeQueuedMock: vi.fn(),
    sendMock: vi.fn(),
}))

vi.mock('@/features/feedback', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getQueuedFeedback: getQueuedMock,
    removeQueuedFeedback: removeQueuedMock,
    sendFeedback: sendMock,
}))

vi.mock('@/features/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => authState,
}))

const item = (id: string, sessionBrandId?: string): QueuedFeedback => ({
    id,
    ...(sessionBrandId ? { sessionBrandId } : {}),
    category: 'bug',
    message: `message ${id}`,
    queuedAt: '2026-10-15T10:00:00.000Z',
})

const removedIds = () => removeQueuedMock.mock.calls.map(([id]) => id)

describe('FeedbackSyncProvider', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        authState.brand = { id: 'brand-a' }
        removeQueuedMock.mockResolvedValue(undefined)
        vi.spyOn(console, 'warn').mockImplementation(() => {})
    })

    it('drops an item the server rejected with a 4xx and still sends the rest', async () => {
        getQueuedMock.mockResolvedValue([item('bad'), item('good')])
        sendMock.mockImplementation(async ({ message }: { message: string }) => {
            if (message === 'message bad') throw new ApiError('invalid', 400, 'bad_request')
        })

        render(<FeedbackSyncProvider><span /></FeedbackSyncProvider>)

        await waitFor(() => expect(removedIds()).toEqual(['bad', 'good']))
        expect(sendMock).toHaveBeenCalledTimes(2)
        expect(console.warn).toHaveBeenCalled()
    })

    // A route the API does not have yet answers plain text, which parseResponse reads as an empty code.
    it('keeps an item rejected with a 4xx that carries no code', async () => {
        getQueuedMock.mockResolvedValue([item('first'), item('second')])
        sendMock.mockRejectedValue(new ApiError('not found', 404, ''))

        render(<FeedbackSyncProvider><span /></FeedbackSyncProvider>)

        await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(1))
        expect(removeQueuedMock).not.toHaveBeenCalled()
    })

    it('keeps the queue and stops draining on a 5xx', async () => {
        getQueuedMock.mockResolvedValue([item('first'), item('second')])
        sendMock.mockRejectedValue(new ApiError('down', 503, 'unavailable'))

        render(<FeedbackSyncProvider><span /></FeedbackSyncProvider>)

        await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(1))
        expect(removeQueuedMock).not.toHaveBeenCalled()
    })

    it('keeps the queue and stops draining on a network error', async () => {
        getQueuedMock.mockResolvedValue([item('first'), item('second')])
        sendMock.mockRejectedValue(new TypeError('Failed to fetch'))

        render(<FeedbackSyncProvider><span /></FeedbackSyncProvider>)

        await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(1))
        expect(removeQueuedMock).not.toHaveBeenCalled()
    })

    it.each([401, 403, 408, 429])('keeps an item rejected with %i, which is about the session or the moment, not the item', async (status) => {
        getQueuedMock.mockResolvedValue([item('first'), item('second')])
        sendMock.mockRejectedValue(new ApiError('later', status, 'x'))

        render(<FeedbackSyncProvider><span /></FeedbackSyncProvider>)

        await waitFor(() => expect(sendMock).toHaveBeenCalledTimes(1))
        expect(removeQueuedMock).not.toHaveBeenCalled()
    })

    // The API credits feedback to whoever's JWT sends it, so a brand A item flushed
    // under brand B would be attributed to B.
    describe('attribution', () => {
        // A fresh element per call: rerendering the same one lets React bail out.
        const tree = () => <FeedbackSyncProvider><span /></FeedbackSyncProvider>

        it('does not send another brand\'s item and leaves it queued', async () => {
            authState.brand = { id: 'brand-b' }
            getQueuedMock.mockResolvedValue([item('a-item', 'brand-a'), item('b-item', 'brand-b')])
            sendMock.mockResolvedValue(undefined)

            render(tree())

            await waitFor(() => expect(removedIds()).toEqual(['b-item']))
            expect(sendMock).toHaveBeenCalledTimes(1)
            expect(sendMock).toHaveBeenCalledWith({ category: 'bug', message: 'message b-item' })
        })

        it('sends the item once its own brand is signed in again', async () => {
            authState.brand = { id: 'brand-b' }
            getQueuedMock.mockResolvedValue([item('a-item', 'brand-a')])
            sendMock.mockResolvedValue(undefined)
            const { rerender } = render(tree())
            await waitFor(() => expect(getQueuedMock).toHaveBeenCalled())
            expect(sendMock).not.toHaveBeenCalled()

            authState.brand = { id: 'brand-a' }
            rerender(tree())

            await waitFor(() => expect(removedIds()).toEqual(['a-item']))
            expect(sendMock).toHaveBeenCalledTimes(1)
        })

        // Cached before the stamp existed: nothing says whose it was, so the brand
        // that is signed in now is the best answer there is.
        it('sends an unstamped item under the current brand', async () => {
            getQueuedMock.mockResolvedValue([item('old')])
            sendMock.mockResolvedValue(undefined)

            render(tree())

            await waitFor(() => expect(removedIds()).toEqual(['old']))
            expect(sendMock).toHaveBeenCalledTimes(1)
        })

        it('sends nothing while no brand is signed in', async () => {
            authState.brand = null
            getQueuedMock.mockResolvedValue([item('old'), item('a-item', 'brand-a')])

            render(tree())

            await new Promise((resolve) => setTimeout(resolve, 20))
            expect(sendMock).not.toHaveBeenCalled()
        })
    })
})

