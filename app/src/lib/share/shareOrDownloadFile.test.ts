import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shareOrDownloadFile } from './shareOrDownloadFile'

const file = {
  blob: new Blob(['x']),
  filename: 'a.pdf',
  mimeType: 'application/pdf',
  shareTitle: 't',
  shareText: 'x',
}

function stubNavigator(share: (data: ShareData) => Promise<void>, canShare = true) {
  Object.defineProperty(navigator, 'canShare', { value: () => canShare, configurable: true })
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'canShare')
  Reflect.deleteProperty(navigator, 'share')
})

describe('shareOrDownloadFile', () => {
  it('reports shared when the share sheet completes', async () => {
    stubNavigator(async () => {})
    await expect(shareOrDownloadFile(file)).resolves.toBe('shared')
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled()
  })

  it('reports cancelled, and does not download, when the share sheet is dismissed', async () => {
    stubNavigator(async () => {
      throw new DOMException('dismissed', 'AbortError')
    })
    await expect(shareOrDownloadFile(file)).resolves.toBe('cancelled')
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled()
  })

  it('reports downloaded when file sharing is unsupported', async () => {
    stubNavigator(async () => {}, false)
    await expect(shareOrDownloadFile(file)).resolves.toBe('downloaded')
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledOnce()
  })

  it('falls back to a download when sharing fails for another reason', async () => {
    stubNavigator(async () => {
      throw new Error('boom')
    })
    await expect(shareOrDownloadFile(file)).resolves.toBe('downloaded')
  })
})
