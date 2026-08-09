/// <reference types="node" />
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'

// jsdom's navigator.language defaults to "en-US" regardless of host locale.
// LanguageProvider's detectLanguage() falls back to that when nothing is
// stored, so without this pin every test would render the app's English
// dictionary instead of the pt-BR default real (Brazilian) users get.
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

// Chakra's PinInput (Zag-js) schedules some of its internal DOM sync via a
// microtask independent of React's act()/testing-library's cleanup timing.
// Under jsdom this occasionally fires just after a test unmounts the
// component, throwing against a stale element reference — harmless (the
// actual PIN behavior is asserted directly in tests), but it otherwise fails
// the whole run as an unhandled exception. Narrowly matched so any other
// uncaught error still fails loudly.
process.on('uncaughtException', (err) => {
  const isZagPinInputSyncNoise =
    err instanceof TypeError &&
    err.message.includes("setting 'value'") &&
    err.stack?.includes('@zag-js/pin-input')
  if (!isZagPinInputSyncNoise) throw err
})
