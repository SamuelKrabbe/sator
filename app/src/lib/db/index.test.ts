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

    // Guarda o open bloqueado: sem handler onblocked a promise nunca resolve e todo
    // await openDB() trava.
    it('rejects instead of hanging when a stale lower-version connection blocks the upgrade', async () => {
        // Uma aba antiga sem correção: abre abaixo da versão atual, sem handler de
        // versionchange próprio.
        staleConnection = await new Promise<IDBDatabase>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 5)
            req.onupgradeneeded = () => {}
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })

        await expect(openDB()).rejects.toThrow(/blocked/i)
    })

    // Regressão: onversionchange fechava a conexão mas deixava o dbPromise memoizado nela,
    // e todo openDB() seguinte devolvia um handle fechado.
    it('reopens after another connection closes ours via versionchange', async () => {
        const db = await openDB()

        // deleteDatabase dispara `versionchange` nas conexões abertas, como faria o bump de
        // DB_VERSION de um build novo em outra aba.
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked — versionchange did not close the connection'))
        })

        const reopened = await openDB()
        expect(reopened).not.toBe(db)
        expect(() => reopened.transaction('standards', 'readonly')).not.toThrow()
    })

    // Uma instalação v6 não tem store de logos; o bump é o que o cria, e é a ele que uma
    // fila existente sobrevive.
    it('upgrades a v6 database by adding logo_images and keeping existing rows', async () => {
        await openDB()
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked'))
        })
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 6)
            req.onupgradeneeded = () => {
                req.result.createObjectStore('feedback_queue', { keyPath: 'id' }).put({ id: 'keep' })
            }
            req.onsuccess = () => {
                req.result.close()
                resolve()
            }
            req.onerror = () => reject(req.error)
        })

        const db = await openDB()

        expect(db.objectStoreNames.contains('logo_images')).toBe(true)
        const kept = await new Promise((resolve, reject) => {
            const req = db.transaction('feedback_queue', 'readonly').objectStore('feedback_queue').get('keep')
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })
        expect(kept).toEqual({ id: 'keep' })
    })

    // O store do rodapé chegou na v8; um logo em cache tem de sobreviver ao upgrade.
    it('upgrades a v7 database by adding footer entries and keeping cached logos', async () => {
        await openDB()
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked'))
        })
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 7)
            req.onupgradeneeded = () => {
                req.result.createObjectStore('logo_images', { keyPath: 'id' }).put({ id: 'logo' })
            }
            req.onsuccess = () => {
                req.result.close()
                resolve()
            }
            req.onerror = () => reject(req.error)
        })

        const db = await openDB()

        expect(db.objectStoreNames.contains('footer_entries')).toBe(true)
        const kept = await new Promise((resolve, reject) => {
            const req = db.transaction('logo_images', 'readonly').objectStore('logo_images').get('logo')
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })
        expect(kept).toEqual({ id: 'logo' })
    })

    it('upgrades a v8 database by moving the footer to its renamed store', async () => {
        await openDB()
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.deleteDatabase(DB_NAME)
            req.onsuccess = () => resolve()
            req.onerror = () => reject(req.error)
            req.onblocked = () => reject(new Error('delete blocked'))
        })
        await new Promise<void>((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 8)
            req.onupgradeneeded = () => {
                req.result.createObjectStore('credits', { keyPath: 'id' }).put({ id: 'old' })
                req.result.createObjectStore('logo_images', { keyPath: 'id' }).put({ id: 'logo' })
            }
            req.onsuccess = () => {
                req.result.close()
                resolve()
            }
            req.onerror = () => reject(req.error)
        })

        const db = await openDB()

        expect(db.objectStoreNames.contains('credits')).toBe(false)
        expect(db.objectStoreNames.contains('footer_entries')).toBe(true)
        expect(db.objectStoreNames.contains('logo_images')).toBe(true)
        // Um aparelho offline tem de manter o rodapé ao renomear, sem cair no par embutido.
        const moved = await new Promise((resolve, reject) => {
            const req = db.transaction('footer_entries', 'readonly').objectStore('footer_entries').get('old')
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => reject(req.error)
        })
        expect(moved).toEqual({ id: 'old' })
    })
})
