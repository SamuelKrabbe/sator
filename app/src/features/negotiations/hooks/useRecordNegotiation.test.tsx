import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { LanguageProvider } from '@/i18n'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { Result } from '@/features/calculator'
import { getQueuedNegotiations, removeQueuedNegotiation } from '../storage/negotiationQueue'
import * as queue from '../storage/negotiationQueue'
import { subscribeNegotiationFlush } from '../context/flushSignal'
import { useRecordNegotiation } from './useRecordNegotiation'

const { authState } = vi.hoisted(() => ({ authState: { brand: { id: 'brand-a' } as { id: string } | null } }))

vi.mock('@/features/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => authState,
}))

const result: Result = {
    pureAndViableSeedsPerM2: '100',
    pureAndViableSeedsPerLinearM: '10',
    establishedPlantsPerM2: '80',
    establishedPlantsPerLinearM: '8',
    investmentPerHectare: '400',
    pms: '25',
}
const input = {
    kind: 'calculation',
    format: 'pdf',
    delivery: 'shared',
    client: { clientName: 'Ana', farmName: 'Boa Vista' },
    entries: [{ form: { ...emptyForm, cultivarName: 'Marandu', weightPerHectare: '10' }, result, standardName: 'Podium', areaHa: 5 }],
} as const

const wrapper = ({ children }: { children: ReactNode }) => <LanguageProvider>{children}</LanguageProvider>

describe('useRecordNegotiation', () => {
    beforeEach(async () => {
        authState.brand = { id: 'brand-a' }
        for (const item of await getQueuedNegotiations()) await removeQueuedNegotiation(item.id)
    })

    afterEach(() => {
        vi.restoreAllMocks()
        localStorage.clear()
    })

    it('queues the built record under the session brand and asks for a flush', async () => {
        const flush = vi.fn()
        const unsubscribe = subscribeNegotiationFlush(flush)
        const { result: hook } = renderHook(() => useRecordNegotiation(), { wrapper })

        hook.current(input)

        await waitFor(() => expect(flush).toHaveBeenCalledTimes(1))
        unsubscribe()
        const queued = await getQueuedNegotiations()
        expect(queued).toHaveLength(1)
        expect(queued[0].sessionBrandId).toBe('brand-a')
        expect(queued[0].payload).toMatchObject({
            kind: 'calculation',
            format: 'pdf',
            delivery: 'shared',
            currency: 'BRL',
            client_name: 'Ana',
            farm_name: 'Boa Vista',
        })
        expect(queued[0].payload.items[0]).toMatchObject({ cultivar_name: 'Marandu', area_ha: 5, volume_kg: 50, value: 2000 })
    })

    it('uses the app language for the currency', async () => {
        localStorage.setItem('sator-app-language', 'en')
        const { result: hook } = renderHook(() => useRecordNegotiation(), { wrapper })

        hook.current(input)

        await waitFor(async () => expect(await getQueuedNegotiations()).toHaveLength(1))
        expect((await getQueuedNegotiations())[0].payload.currency).toBe('USD')
    })

    it('records nothing without a session brand, and does not throw', async () => {
        authState.brand = null
        const flush = vi.fn()
        const unsubscribe = subscribeNegotiationFlush(flush)
        const { result: hook } = renderHook(() => useRecordNegotiation(), { wrapper })

        expect(() => hook.current(input)).not.toThrow()

        await new Promise((resolve) => setTimeout(resolve, 20))
        unsubscribe()
        expect(await getQueuedNegotiations()).toEqual([])
        expect(flush).not.toHaveBeenCalled()
    })

    it('logs a warning and stays silent when the queue write fails', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        vi.spyOn(queue, 'enqueueNegotiation').mockRejectedValue(new Error('quota'))
        const { result: hook } = renderHook(() => useRecordNegotiation(), { wrapper })

        expect(() => hook.current(input)).not.toThrow()

        await waitFor(() => expect(warn).toHaveBeenCalled())
    })
})
