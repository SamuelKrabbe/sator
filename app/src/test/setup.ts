/// <reference types="node" />
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'

// jsdom reports en-US, so without this pin every test renders English instead of
// the pt-BR default real users get.
Object.defineProperty(window.navigator, 'language', {
    writable: true,
    configurable: true,
    value: 'pt-BR',
})

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => { },
    removeListener: () => { },
    addEventListener: () => { },
    removeEventListener: () => { },
    dispatchEvent: () => false,
  }),
})

// Zag syncs the PIN input on a microtask outside act(), which can throw against a
// stale element after unmount. Narrowly matched so other errors still fail.
process.on('uncaughtException', (err) => {
  const isZagPinInputSyncNoise =
    err instanceof TypeError &&
    err.message.includes("setting 'value'") &&
    err.stack?.includes('@zag-js/pin-input')
  if (!isZagPinInputSyncNoise) throw err
})

// jsdom ships no IntersectionObserver; components that watch an element cross the
// fold would otherwise throw on mount rather than fail on behaviour.
class NoopIntersectionObserver {
  observe() { }
  unobserve() { }
  disconnect() { }
  takeRecords() { return [] }
  root = null
  rootMargin = ''
  thresholds = []
}
Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  configurable: true,
  value: NoopIntersectionObserver,
})
globalThis.IntersectionObserver = NoopIntersectionObserver as unknown as typeof IntersectionObserver
