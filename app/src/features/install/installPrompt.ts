// Imported by main.tsx before React mounts: beforeinstallprompt can fire before any
// component exists, and it is app/-only, which is why it is not in the shared pwa.ts.
export type InstallAvailability = 'prompt' | 'ios' | null
export type InstallSnapshot = { availability: InstallAvailability; iosStepsOpen: boolean }

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

const listeners = new Set<() => void>()
let deferred: BeforeInstallPromptEvent | null = null
let installed = false
let iosStepsOpen = false
let snapshot: InstallSnapshot = { availability: null, iosStepsOpen: false }

function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches
}

// Safari is the only iOS browser that can add to the home screen from its share
// sheet; Chrome, Firefox and Edge there cannot, so offering the steps would mislead.
function isIosSafari(): boolean {
  const ua = navigator.userAgent
  const isIos = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return isIos && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

function availability(): InstallAvailability {
  if (installed || isStandalone()) return null
  if (deferred) return 'prompt'
  return isIosSafari() ? 'ios' : null
}

function refresh(): void {
  const next = availability()
  if (snapshot.availability === next && snapshot.iosStepsOpen === iosStepsOpen) return
  snapshot = { availability: next, iosStepsOpen }
  listeners.forEach((listener) => listener())
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getInstallSnapshot(): InstallSnapshot {
  return snapshot
}

export function requestInstall(): void {
  if (deferred) {
    const event = deferred
    // prompt() works once per event; a spent one must not keep the row alive.
    deferred = null
    refresh()
    const warn = (err: unknown) => console.warn('[install] The install prompt failed:', err)
    try {
      Promise.resolve(event.prompt()).catch(warn)
    } catch (err) {
      warn(err)
    }
    return
  }
  if (availability() === 'ios') {
    iosStepsOpen = true
    refresh()
  }
}

export function closeIosSteps(): void {
  iosStepsOpen = false
  refresh()
}

window.addEventListener('beforeinstallprompt', (event) => {
  // Also silences Chrome's own mini-infobar; the account row and one toast replace it.
  event.preventDefault()
  deferred = event as BeforeInstallPromptEvent
  refresh()
})

window.addEventListener('appinstalled', () => {
  installed = true
  deferred = null
  refresh()
})

refresh()
