import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { ApiError } from '@/lib/api'
import type { QueuedFeedback } from '@/features/feedback'
import { FeedbackSyncProvider } from './FeedbackSyncProvider'

const { getQueuedMock, removeQueuedMock, sendMock } = vi.hoisted(() => ({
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

const item = (id: string): QueuedFeedback => ({
    id,
    category: 'bug',
    message: `message ${id}`,
    queuedAt: '2026-10-15T10:00:00.000Z',
})

const removedIds = () => removeQueuedMock.mock.calls.map(([id]) => id)

describe('FeedbackSyncProvider', () => {
    beforeEach(() => {
        vi.clearAllMocks()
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
})
