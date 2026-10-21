import { describe, expect, it } from 'vitest'
import { readableUrl } from './url'

describe('readableUrl', () => {
    it('shows the accents a browser percent-encodes when the address is copied', () => {
        expect(readableUrl('https://www.pastocerto.com/details/58/BRS-Carin%C3%A1s')).toBe('https://www.pastocerto.com/details/58/BRS-Carinás')
    })

    it('keeps a reserved escape, which would change where the link goes', () => {
        expect(readableUrl('https://example.com/a%2Fb?q=1%262')).toBe('https://example.com/a%2Fb?q=1%262')
    })

    it('leaves a malformed escape as typed', () => {
        expect(readableUrl('https://example.com/100%')).toBe('https://example.com/100%')
    })
})
