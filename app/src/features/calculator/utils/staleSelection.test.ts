import { describe, expect, it } from 'vitest'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import { findStaleSelection } from './staleSelection'

const cultivars = [
    { id: 'c1', name: 'Marandu' },
    { id: 'c2', name: 'BRS Zuri' },
] as CultivarResponse[]

const standards: StandardWithPms[] = [{ id: 's1', name: 'Podium', pms: { c1: 25 } }]

const held = { cultivarName: 'Marandu', cultivarStandard: 's1' }

describe('findStaleSelection', () => {
    it('reports nothing while both selections still resolve', () => {
        expect(findStaleSelection(held, cultivars, standards, false)).toBeNull()
    })

    it('reports nothing for an untouched form', () => {
        expect(findStaleSelection({ cultivarName: '', cultivarStandard: '' }, cultivars, standards, false)).toBeNull()
    })

    // A equipe renomeou ou apagou a cultivar no meio da sessão. O nome é a única referência
    // que o form guarda, então ele deixa de resolver e a base BRS muda em silêncio junto.
    it('reports the cultivar when its name no longer resolves', () => {
        expect(findStaleSelection({ ...held, cultivarName: 'Marandu 2' }, cultivars, standards, false)).toBe('cultivar')
    })

    // A equipe editou ou apagou o padrão. O form guarda um id, então o select fica vazio
    // e qualquer resultado na tela foi calculado sobre uma linha que não existe mais.
    it('reports the standard when its id is no longer in the list', () => {
        expect(findStaleSelection({ ...held, cultivarStandard: 's9' }, cultivars, standards, false)).toBe('standard')
    })

    it('reports the cultivar first, since the standards list depends on it', () => {
        expect(findStaleSelection({ cultivarName: 'Gone', cultivarStandard: 's9' }, cultivars, standards, false)).toBe('cultivar')
    })

    // "Outro" é uma opção sintética em que o usuário digitou um PMS; não está em lista nenhuma.
    it('never reports the custom standard option', () => {
        expect(findStaleSelection({ ...held, cultivarStandard: 'other' }, cultivars, standards, false)).toBeNull()
    })

    // Cada guarda abaixo impede que uma lista ainda não chegada pareça uma exclusão —
    // isso apagaria uma sessão restaurada do sessionStorage no reload.
    it('stays silent while the cultivar list is still empty', () => {
        expect(findStaleSelection(held, [], standards, false)).toBeNull()
    })

    it('stays silent while the standards list is still loading', () => {
        expect(findStaleSelection(held, cultivars, [], true)).toBeNull()
    })

    it('stays silent while the standards list is still empty', () => {
        expect(findStaleSelection(held, cultivars, [], false)).toBeNull()
    })

    // A troca para BRS é legítima e quem chama limpa o padrão por conta própria; até a
    // cultivar resolver, não há como saber qual lista vale.
    it('stays silent about the standard while the cultivar itself is unresolved', () => {
        expect(findStaleSelection({ cultivarName: 'Gone', cultivarStandard: 's9' }, [], standards, false)).toBeNull()
    })
})
