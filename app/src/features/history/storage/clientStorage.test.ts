import { beforeEach, describe, expect, it } from 'vitest'
import { CLIENTS_MAX, RETENTION_MS, forgetClient, listClients, rememberClient } from './clientStorage'

declare const __APP_NAME__: string

const NOW = Date.UTC(2026, 9, 18, 12)
const LOCAL_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_local`

beforeEach(async () => {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(LOCAL_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('delete blocked'))
  })
})

describe('client suggestions', () => {
  it('rememberClient upserts by normalized name and updates lastUsed', async () => {
    await rememberClient('brand-1', 'João Silva', 'Fazenda Velha', NOW)
    await rememberClient('brand-1', '  joao silva ', 'Fazenda Nova', NOW + 5000)

    const clients = await listClients('brand-1', NOW + 5000)

    expect(clients).toHaveLength(1)
    expect(clients[0]).toMatchObject({ clientName: 'joao silva', farmName: 'Fazenda Nova', lastUsed: NOW + 5000 })
  })

  it('keeps the earlier farm when the new one is blank', async () => {
    await rememberClient('brand-1', 'João', 'Fazenda Boa', NOW)
    await rememberClient('brand-1', 'João', '', NOW + 1)

    expect((await listClients('brand-1', NOW + 1))[0].farmName).toBe('Fazenda Boa')
  })

  it('remembers nothing for a blank name', async () => {
    await rememberClient('brand-1', '   ', 'Fazenda', NOW)
    expect(await listClients('brand-1', NOW)).toEqual([])
  })

  it('lists the most recently used first', async () => {
    await rememberClient('brand-1', 'Ana', '', NOW)
    await rememberClient('brand-1', 'Bia', '', NOW + 1)
    expect((await listClients('brand-1', NOW + 1)).map((c) => c.clientName)).toEqual(['Bia', 'Ana'])
  })

  it('keeps the newest 50', async () => {
    for (let i = 0; i < CLIENTS_MAX + 4; i++) await rememberClient('brand-1', `Cliente ${i}`, '', NOW + i)

    const kept = await listClients('brand-1', NOW + CLIENTS_MAX + 4)

    expect(kept).toHaveLength(CLIENTS_MAX)
    expect(kept[0].clientName).toBe(`Cliente ${CLIENTS_MAX + 3}`)
  })

  it('drops suggestions older than 90 days', async () => {
    await rememberClient('brand-1', 'Antigo', '', NOW - RETENTION_MS - 1)
    await rememberClient('brand-1', 'Recente', '', NOW)
    expect((await listClients('brand-1', NOW)).map((c) => c.clientName)).toEqual(['Recente'])
  })

  it("never shows another brand's clients, and deletes them", async () => {
    await rememberClient('brand-2', 'Do outro', 'Fazenda', NOW)
    await rememberClient('brand-1', 'Meu', '', NOW)

    expect((await listClients('brand-1', NOW)).map((c) => c.clientName)).toEqual(['Meu'])
    expect(await listClients('brand-2', NOW)).toEqual([])
  })

  it("does not carry another brand's farm onto an upsert", async () => {
    await rememberClient('brand-2', 'João', 'Fazenda do outro', NOW)
    await rememberClient('brand-1', 'João', '', NOW + 1)

    expect((await listClients('brand-1', NOW + 1))[0].farmName).toBe('')
  })

  it('forgetClient removes one suggestion', async () => {
    await rememberClient('brand-1', 'Ana', '', NOW)
    await rememberClient('brand-1', 'Bia', '', NOW + 1)
    await forgetClient('ana')
    expect((await listClients('brand-1', NOW + 1)).map((c) => c.clientName)).toEqual(['Bia'])
  })
})
