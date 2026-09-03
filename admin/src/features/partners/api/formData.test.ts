import { describe, it, expect } from 'vitest'
import { toBrandFormData } from './partnerBrands'
import { toPartnerFormData } from './partners'

const logo = new File(['x'], 'logo.png', { type: 'image/png' })

describe('toBrandFormData', () => {
    it('sends the chosen plate', () => {
        const form = toBrandFormData({ name: 'Golden', code: '5555', logo, logo_plate: 'dark' })
        expect(form.get('logo_plate')).toBe('dark')
    })

    // An omitted plate must stay omitted: the API reads a missing field as
    // "leave it alone", and an empty string as a malformed request.
    it('omits the plate when the caller did not set one', () => {
        const form = toBrandFormData({ name: 'Golden', code: '5555', logo })
        expect(form.has('logo_plate')).toBe(false)
    })
})

describe('toPartnerFormData', () => {
    it('sends the chosen plate', () => {
        const form = toPartnerFormData({ name: 'Germano', slug: 'germano', logo, logo_plate: 'dark' })
        expect(form.get('logo_plate')).toBe('dark')
    })

    it('omits the plate when the caller did not set one', () => {
        const form = toPartnerFormData({ name: 'Germano', slug: 'germano', logo })
        expect(form.has('logo_plate')).toBe(false)
    })
})
