import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type InstallModule = typeof import('./installPrompt')

const IOS_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'
const IOS_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1'

function stubUserAgent(ua: string, platform = 'iPhone', maxTouchPoints = 5) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)
  // O jsdom não define maxTouchPoints, então não há o que o spyOn envolver.
  Object.defineProperty(navigator, 'maxTouchPoints', { value: maxTouchPoints, configurable: true })
}

function stubStandalone(standalone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: standalone && query === '(display-mode: standalone)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

function promptEvent() {
  const prompt = vi.fn().mockResolvedValue(undefined)
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt })
  return { event, prompt }
}

// Os listeners se registram no import, então cada caso recebe um módulo novo e uma window limpa.
async function load(): Promise<InstallModule> {
  vi.resetModules()
  return import('./installPrompt')
}

beforeEach(() => {
  stubStandalone(false)
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'standalone')
  Reflect.deleteProperty(navigator, 'maxTouchPoints')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('installPrompt', () => {
  it('reports nothing on a desktop browser that never fired the event', async () => {
    const install = await load()
    expect(install.getInstallSnapshot()).toEqual({ availability: null, iosStepsOpen: false })
  })

  it("captures beforeinstallprompt with preventDefault and reports 'prompt'", async () => {
    const install = await load()
    const { event } = promptEvent()
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(install.getInstallSnapshot().availability).toBe('prompt')
  })

  it('requestInstall calls prompt() once and drops the spent event', async () => {
    const install = await load()
    const { event, prompt } = promptEvent()
    window.dispatchEvent(event)
    install.requestInstall()
    install.requestInstall()
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(install.getInstallSnapshot().availability).toBeNull()
  })

  it('warns instead of throwing when prompt() rejects', async () => {
    const install = await load()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { event, prompt } = promptEvent()
    prompt.mockRejectedValue(new Error('not allowed'))
    window.dispatchEvent(event)
    install.requestInstall()
    await vi.waitFor(() => expect(warn).toHaveBeenCalled())
  })

  it('appinstalled hides it', async () => {
    const install = await load()
    window.dispatchEvent(promptEvent().event)
    window.dispatchEvent(new Event('appinstalled'))
    expect(install.getInstallSnapshot().availability).toBeNull()
  })

  it('standalone display-mode reports null even with the event', async () => {
    stubStandalone(true)
    const install = await load()
    window.dispatchEvent(promptEvent().event)
    expect(install.getInstallSnapshot().availability).toBeNull()
  })

  it('iOS Safari user agent without the event reports ios', async () => {
    stubUserAgent(IOS_SAFARI)
    const install = await load()
    expect(install.getInstallSnapshot().availability).toBe('ios')
  })

  it('iPadOS that presents as a Mac reports ios', async () => {
    stubUserAgent(MAC_SAFARI, 'MacIntel', 5)
    const install = await load()
    expect(install.getInstallSnapshot().availability).toBe('ios')
  })

  it('a real Mac without touch reports null', async () => {
    stubUserAgent(MAC_SAFARI, 'MacIntel', 0)
    const install = await load()
    expect(install.getInstallSnapshot().availability).toBeNull()
  })

  it('iOS Chrome (CriOS) reports null', async () => {
    stubUserAgent(IOS_CHROME)
    const install = await load()
    expect(install.getInstallSnapshot().availability).toBeNull()
  })

  it('iOS opened from the home screen (navigator.standalone) reports null', async () => {
    stubUserAgent(IOS_SAFARI)
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })
    const install = await load()
    expect(install.getInstallSnapshot().availability).toBeNull()
  })

  it('requestInstall on iOS opens the steps and closeIosSteps closes them', async () => {
    stubUserAgent(IOS_SAFARI)
    const install = await load()
    install.requestInstall()
    expect(install.getInstallSnapshot().iosStepsOpen).toBe(true)
    install.closeIosSteps()
    expect(install.getInstallSnapshot().iosStepsOpen).toBe(false)
  })

  it('keeps the snapshot referentially stable until something changes', async () => {
    const install = await load()
    const first = install.getInstallSnapshot()
    expect(install.getInstallSnapshot()).toBe(first)
    window.dispatchEvent(promptEvent().event)
    expect(install.getInstallSnapshot()).not.toBe(first)
  })

  it('notifies subscribers and stops after unsubscribe', async () => {
    const install = await load()
    const listener = vi.fn()
    const unsubscribe = install.subscribeInstall(listener)
    window.dispatchEvent(promptEvent().event)
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
    window.dispatchEvent(new Event('appinstalled'))
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
