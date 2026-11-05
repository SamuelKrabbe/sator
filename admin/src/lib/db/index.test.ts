import { afterEach, describe, expect, it } from 'vitest'
import { openDB } from './index'

declare const __APP_NAME__: string

// Duplica a derivação de uma linha não exportada em vez de exportá-la para um teste.
const DB_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_db`

describe('openDB', () => {
    let staleConnection: IDBDatabase | null = null

    afterEach(() => {
        staleConnection?.close()
        staleConnection = null
    })

    // Cobre o open bloqueado: sem handler onblocked a promise nunca assenta e todo await openDB() trava.
    it('rejects instead of hanging when a stale lower-version connection blocks the upgrade', async () => {
        // Uma aba antiga sem correção: abre abaixo da versão atual, sem handler de versionchange próprio.
        staleConnection = await new Promise<IDBDatabase>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 3)
            req.onupgradeneeded = () => {}
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })

        await expect(openDB()).rejects.toThrow(/blocked/i)
    })

    // Regressão: onversionchange fechava a conexão mas deixava dbPromise memoizado nela, então todo
    // openDB() seguinte devolvia um handle fechado.
    it('reopens after another connection closes ours via versionchange', async () => {
        const db = await openDB()

        // deleteDatabase dispara `versionchange` nas conexões abertas, como faria o aumento de
        // DB_VERSION de um build mais novo em outra aba.
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked — versionchange did not close the connection'))
        })

        const reopened = await openDB()
        expect(reopened).not.toBe(db)
        expect(() => reopened.transaction('brands', 'readonly')).not.toThrow()
    })

    it('has a store for products and one for codes', async () => {
        const db = await openDB()
        expect([...db.objectStoreNames]).toEqual(expect.arrayContaining(['brands', 'partner_brands']))
    })
})
