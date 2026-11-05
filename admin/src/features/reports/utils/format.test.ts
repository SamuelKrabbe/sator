import { describe, expect, it } from 'vitest'
import { formatMetricCompact } from './format'

// Os espaços do Intl variam por build do ICU (U+00A0 vs U+202F), então compara com espaços normalizados.
const norm = (s: string) => s.replace(/\s/g, ' ')

describe('formatMetricCompact', () => {
    it('shortens money to a magnitude suffix and keeps the currency written out', () => {
        expect(norm(formatMetricCompact('value_brl', 1234567.89, 'pt-BR'))).toBe('R$ 1,2 mi')
        expect(norm(formatMetricCompact('value_usd', 250000, 'pt-BR'))).toBe('US$ 250 mil')
    })

    it('shortens volume and counts the same way', () => {
        expect(norm(formatMetricCompact('volume_kg', 54000, 'pt-BR'))).toBe('54 mil kg')
        expect(formatMetricCompact('count', 950, 'pt-BR')).toBe('950')
    })

    it('follows the locale', () => {
        expect(norm(formatMetricCompact('value_brl', 1234567.89, 'en'))).toBe('R$ 1.2M')
    })
})
