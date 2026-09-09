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

    // Staff renamed or deleted the cultivar mid-session. The name is the only handle
    // the form keeps, so it stops resolving and the BRS basis silently flips with it.
    it('reports the cultivar when its name no longer resolves', () => {
        expect(findStaleSelection({ ...held, cultivarName: 'Marandu 2' }, cultivars, standards, false)).toBe('cultivar')
    })

    // Staff edited or deleted the standard. The form holds an id, so the select goes
    // blank and any result on screen was computed against a row that is gone.
    it('reports the standard when its id is no longer in the list', () => {
        expect(findStaleSelection({ ...held, cultivarStandard: 's9' }, cultivars, standards, false)).toBe('standard')
    })

    it('reports the cultivar first, since the standards list depends on it', () => {
        expect(findStaleSelection({ cultivarName: 'Gone', cultivarStandard: 's9' }, cultivars, standards, false)).toBe('cultivar')
    })

    // "Other" is a synthetic option the user typed a PMS into; it is in no list.
    it('never reports the custom standard option', () => {
        expect(findStaleSelection({ ...held, cultivarStandard: 'other' }, cultivars, standards, false)).toBeNull()
    })

    // Every guard below stops a list that has not arrived yet from reading as a
    // deletion — that would wipe a session restored from sessionStorage on reload.
    it('stays silent while the cultivar list is still empty', () => {
        expect(findStaleSelection(held, [], standards, false)).toBeNull()
    })

    it('stays silent while the standards list is still loading', () => {
        expect(findStaleSelection(held, cultivars, [], true)).toBeNull()
    })

    it('stays silent while the standards list is still empty', () => {
        expect(findStaleSelection(held, cultivars, [], false)).toBeNull()
    })

    // The BRS swap is legitimate and the caller clears the standard itself; until the
    // cultivar resolves there is no way to know which list should apply.
    it('stays silent about the standard while the cultivar itself is unresolved', () => {
        expect(findStaleSelection({ cultivarName: 'Gone', cultivarStandard: 's9' }, [], standards, false)).toBeNull()
    })
})
