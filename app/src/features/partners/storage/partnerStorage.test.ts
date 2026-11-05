import { describe, expect, it } from 'vitest'
import type { PartnerResponse } from '@/features/partners'
import { getAllPartners, replacePartners, savePartner } from './partnerStorage'

function partner(id: string): PartnerResponse {
    return { id, name: id, slug: id, logo_image_id: '', is_active: true, created_at: '', updated_at: '' }
}

describe('replacePartners', () => {
    // Aparelhos guardavam o parceiro de toda loja antes de as sessões de marca perderem a lista.
    it('leaves exactly the given partners, purging every other', async () => {
        await savePartner(partner('other-store'))
        await savePartner(partner('own'))
        await replacePartners([partner('own')])
        expect((await getAllPartners()).map((p) => p.id)).toEqual(['own'])
    })
})
