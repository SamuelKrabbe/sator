import { describe, expect, it } from 'vitest'
import { enqueueFeedback, getQueuedFeedback, removeQueuedFeedback } from './feedbackQueue'

describe('enqueueFeedback', () => {
    it('stamps the item with the session brand that queued it', async () => {
        await enqueueFeedback({ category: 'bug', message: 'broken' }, 'brand-a')

        const queued = await getQueuedFeedback()
        expect(queued).toHaveLength(1)
        expect(queued[0]).toMatchObject({ category: 'bug', message: 'broken', sessionBrandId: 'brand-a' })
        await removeQueuedFeedback(queued[0].id)
    })
})
