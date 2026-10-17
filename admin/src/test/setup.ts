import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// zag's focus trap arms a return-focus timer on unmount that kills the worker if it
// fires after the file ends. Unmount here: Testing Library's later hook would re-arm it.
afterEach(async () => {
  cleanup()
  await new Promise((resolve) => setTimeout(resolve, 0))
})

// No test may reach the network: a rejection landing after its file ends is unhandled
// and kills the worker. A test that needs a response stubs fetch itself.
globalThis.fetch = (() =>
  Promise.resolve(
    new Response(JSON.stringify({ error: 'network disabled in tests' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    }),
  )) as typeof fetch

// zag calls scroll, pointer-capture and ResizeObserver APIs jsdom lacks. Kept in step
// with app/'s copy by hand: a missing ResizeObserver killed a CI worker.
if (typeof Element.prototype.scrollTo !== 'function') {
  Element.prototype.scrollTo = () => { }
}
if (typeof Element.prototype.hasPointerCapture !== 'function') {
  Element.prototype.hasPointerCapture = () => false
}
if (typeof Element.prototype.setPointerCapture !== 'function') {
  Element.prototype.setPointerCapture = () => { }
}
if (typeof Element.prototype.releasePointerCapture !== 'function') {
  Element.prototype.releasePointerCapture = () => { }
}
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() { }
    unobserve() { }
    disconnect() { }
  } as unknown as typeof ResizeObserver
}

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
