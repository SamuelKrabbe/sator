import { describe, it, expect } from 'vitest'
import { toBrandFormData } from './brands'
import { toPartnerFormData } from './partners'

const logo = new File(['x'], 'logo.png', { type: 'image/png' })

describe('toBrandFormData', () => {
    it('sends the chosen plate', () => {
        const form = toBrandFormData({ name: 'Golden', logo, logo_plate: 'dark' })
        expect(form.get('logo_plate')).toBe('dark')
    })

    // Placa omitida tem de continuar omitida: a API lê campo ausente como "deixe como está" e string
    // vazia como requisição malformada.
    it('omits the plate when the caller did not set one', () => {
        const form = toBrandFormData({ name: 'Golden', logo })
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
