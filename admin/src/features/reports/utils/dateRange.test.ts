import { describe, expect, it } from 'vitest'
import { resolveRange, saoPauloToday } from './dateRange'

describe('resolveRange', () => {
    it('compares this month to the same days of the month before', () => {
        expect(resolveRange('thisMonth', '2026-10-18')).toEqual({
            from: '2026-10-01', to: '2026-10-18', compareFrom: '2026-09-01', compareTo: '2026-09-18',
        })
    })

    it('clamps the compare end to the last day of a shorter month', () => {
        expect(resolveRange('thisMonth', '2026-03-31')).toEqual({
            from: '2026-03-01', to: '2026-03-31', compareFrom: '2026-02-01', compareTo: '2026-02-28',
        })
    })

    it('compares last month, whole, to the month before it', () => {
        expect(resolveRange('lastMonth', '2026-10-18')).toEqual({
            from: '2026-09-01', to: '2026-09-30', compareFrom: '2026-08-01', compareTo: '2026-08-31',
        })
        expect(resolveRange('lastMonth', '2026-03-10')).toEqual({
            from: '2026-02-01', to: '2026-02-28', compareFrom: '2026-01-01', compareTo: '2026-01-31',
        })
        expect(resolveRange('lastMonth', '2026-01-05')).toEqual({
            from: '2025-12-01', to: '2025-12-31', compareFrom: '2025-11-01', compareTo: '2025-11-30',
        })
    })

    it('compares this year to the same span of last year', () => {
        expect(resolveRange('thisYear', '2026-10-18')).toEqual({
            from: '2026-01-01', to: '2026-10-18', compareFrom: '2025-01-01', compareTo: '2025-10-18',
        })
    })

    it('compares the last 12 months to the 12 before', () => {
        expect(resolveRange('last12Months', '2026-10-18')).toEqual({
            from: '2025-10-19', to: '2026-10-18', compareFrom: '2024-10-19', compareTo: '2025-10-18',
        })
    })

    it('compares a custom range to the stretch of equal length right before it', () => {
        expect(resolveRange('custom', '2026-10-18', { from: '2026-10-10', to: '2026-10-14' })).toEqual({
            from: '2026-10-10', to: '2026-10-14', compareFrom: '2026-10-05', compareTo: '2026-10-09',
        })
    })

    it('shifts both ends back one calendar year for the year-ago comparison', () => {
        expect(resolveRange('thisMonth', '2026-10-18', undefined, 'yearAgo')).toEqual({
            from: '2026-10-01', to: '2026-10-18', compareFrom: '2025-10-01', compareTo: '2025-10-18',
        })
        expect(resolveRange('lastMonth', '2026-10-18', undefined, 'yearAgo')).toEqual({
            from: '2026-09-01', to: '2026-09-30', compareFrom: '2025-09-01', compareTo: '2025-09-30',
        })
    })

    it('clamps 02-29 to 02-28 when shifting back to a year without it', () => {
        const r = resolveRange('thisYear', '2028-02-29', undefined, 'yearAgo')
        expect(r.compareTo).toBe('2027-02-28')
        expect(r.compareFrom).toBe('2027-01-01')
    })

    it('falls back to this month when a custom range is missing or inverted', () => {
        expect(resolveRange('custom', '2026-10-18').from).toBe('2026-10-01')
        expect(resolveRange('custom', '2026-10-18', { from: '2026-10-14', to: '2026-10-10' }).from).toBe('2026-10-01')
    })
})

describe('saoPauloToday', () => {
    it('uses the Brasília calendar day, not UTC', () => {
        expect(saoPauloToday(new Date('2026-10-19T01:30:00Z'))).toBe('2026-10-18')
        expect(saoPauloToday(new Date('2026-10-19T03:30:00Z'))).toBe('2026-10-19')
    })
})
