import { useEffect } from 'react'

async function releaseSentinel(sentinel: WakeLockSentinel): Promise<void> {
  try {
    await sentinel.release()
  } catch (error) {
    console.warn('[wakeLock] release failed', error)
  }
}

// Keeps the screen on while a result is being shown to a client across a table, but
// lets go after idleMs without input so a phone left open does not burn its battery.
export function useWakeLock(active: boolean, idleMs = 600_000): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return

    // `cancelled` guards the request that resolves after cleanup: its sentinel would
    // otherwise be held forever with nothing left to release it.
    let cancelled = false
    let requesting = false
    let sentinel: WakeLockSentinel | null = null
    let idleTimer: ReturnType<typeof setTimeout> | undefined

    const acquire = async () => {
      if (cancelled || requesting || sentinel || document.visibilityState !== 'visible') return
      requesting = true
      try {
        const next = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void releaseSentinel(next)
          return
        }
        sentinel = next
        // The browser also ends the lock itself, e.g. when the page is hidden.
        next.addEventListener('release', () => {
          if (sentinel === next) sentinel = null
        })
      } catch (error) {
        console.warn('[wakeLock] request failed', error)
      } finally {
        requesting = false
      }
    }

    const release = () => {
      const held = sentinel
      sentinel = null
      if (held) void releaseSentinel(held)
    }

    const armIdle = () => {
      clearTimeout(idleTimer)
      idleTimer = setTimeout(release, idleMs)
    }

    const onInput = () => {
      armIdle()
      void acquire()
    }

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      armIdle()
      void acquire()
    }

    armIdle()
    void acquire()
    window.addEventListener('pointerdown', onInput)
    window.addEventListener('keydown', onInput)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      clearTimeout(idleTimer)
      window.removeEventListener('pointerdown', onInput)
      window.removeEventListener('keydown', onInput)
      document.removeEventListener('visibilitychange', onVisibility)
      release()
    }
  }, [active, idleMs])
}
