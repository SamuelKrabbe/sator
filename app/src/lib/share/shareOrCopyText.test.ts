import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { toaster } from '@/components/ui'
import { shareOrCopyText } from './shareOrCopyText'

const messages = { copied: 'Resumo copiado', failed: 'Não foi possível copiar' }

function stub(name: 'share' | 'clipboard', value: unknown) {
  Object.defineProperty(navigator, name, { value, configurable: true })
}

let create: MockInstance<typeof toaster.create>

beforeEach(() => {
  create = vi.spyOn(toaster, 'create').mockImplementation(() => 'id')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'share')
  Reflect.deleteProperty(navigator, 'clipboard')
})

describe('shareOrCopyText', () => {
  it('calls navigator.share synchronously, before any await', () => {
    const share = vi.fn(async () => {})
    stub('share', share)
    shareOrCopyText('resumo', messages)
    expect(share).toHaveBeenCalledWith({ text: 'resumo' })
  })

  it('shows nothing when the share sheet is dismissed', async () => {
    const writeText = vi.fn(async () => {})
    stub('clipboard', { writeText })
    stub('share', async () => {
      throw new DOMException('dismissed', 'AbortError')
    })
    shareOrCopyText('resumo', messages)
    await new Promise((r) => setTimeout(r, 10))
    expect(create).not.toHaveBeenCalled()
    expect(writeText).not.toHaveBeenCalled()
  })

  it('copies and says so when sharing is unsupported', async () => {
    const writeText = vi.fn(async () => {})
    stub('clipboard', { writeText })
    shareOrCopyText('resumo', messages)
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(writeText).toHaveBeenCalledWith('resumo')
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Resumo copiado', type: 'success' }))
  })

  it('falls back to the clipboard when sharing fails for another reason', async () => {
    const writeText = vi.fn(async () => {})
    stub('clipboard', { writeText })
    stub('share', async () => {
      throw new Error('boom')
    })
    shareOrCopyText('resumo', messages)
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(writeText).toHaveBeenCalledWith('resumo')
  })

  it('reports a clipboard failure', async () => {
    stub('clipboard', {
      writeText: async () => {
        throw new Error('denied')
      },
    })
    shareOrCopyText('resumo', messages)
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Não foi possível copiar', type: 'error' }))
  })

  // O chamador registra a entrega a partir disto, então uma dispensa nunca pode valer como envio.
  it('resolves to how the text left the app', async () => {
    stub('share', async () => {})
    await expect(shareOrCopyText('resumo', messages)).resolves.toBe('shared')

    stub('share', async () => {
      throw new DOMException('dismissed', 'AbortError')
    })
    await expect(shareOrCopyText('resumo', messages)).resolves.toBeNull()

    Reflect.deleteProperty(navigator, 'share')
    stub('clipboard', { writeText: async () => {} })
    await expect(shareOrCopyText('resumo', messages)).resolves.toBe('copied')

    stub('clipboard', {
      writeText: async () => {
        throw new Error('denied')
      },
    })
    await expect(shareOrCopyText('resumo', messages)).resolves.toBeNull()
  })
})
