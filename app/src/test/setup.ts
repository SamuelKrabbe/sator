/// <reference types="node" />
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Unmounting a dialog schedules a return-focus timer inside zag's focus trap. Left
// pending when a file ends, it fires against a torn-down document and kills the
// worker — "Worker exited unexpectedly", 64 of 65 files passed and nothing failing
// to look at. Unmount here rather than leaving it to Testing Library's own hook,
// which runs after this one and would re-arm the timer.
afterEach(async () => {
  cleanup()
  await new Promise((resolve) => setTimeout(resolve, 0))
})

// No test may reach the network. Left unstubbed, provider bootstraps fetched
// VITE_API_BASE for real — api.example.com.br on CI, and localhost:8080 (a live
// dev API) here. A rejection landing after its file finished is an unhandled
// rejection, which Node turns into an uncaughtException and takes the worker
// down with: "Worker exited unexpectedly", one file short of the total.
// A test that needs a response stubs fetch itself.
globalThis.fetch = (() =>
  Promise.resolve(
    new Response(JSON.stringify({ error: 'network disabled in tests' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    }),
  )) as typeof fetch

// zag's popper drives @floating-ui's autoUpdate from a rAF that can outlive the
// test, and jsdom has no ResizeObserver: the throw lands as an unhandled rejection
// with no test to attach it to, which the handler below turns into a dead worker.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() { }
    unobserve() { }
    disconnect() { }
  } as unknown as typeof ResizeObserver
}
if (typeof Element.prototype.scrollTo !== 'function') {
  Element.prototype.scrollTo = () => { }
}
// Every NumericField focus defers a scrollIntoView by 300ms. On CI's slower runner
// it fires mid-file, throws from a bare Timeout and kills the worker: red since 2026-08-15.
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => { }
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
