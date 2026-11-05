import { useEffect } from 'react'

async function releaseSentinel(sentinel: WakeLockSentinel): Promise<void> {
  try {
    await sentinel.release()
  } catch (error) {
    console.warn('[wakeLock] release failed', error)
  }
}

/**
 * Mantém a tela ligada enquanto um resultado é mostrado ao cliente do outro lado da mesa,
 * mas solta após idleMs sem input para um celular esquecido aberto não gastar a bateria.
 */
export function useWakeLock(active: boolean, idleMs = 600_000): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return

    // `cancelled` protege o pedido que resolve depois do cleanup: o sentinel dele ficaria
    // preso para sempre sem nada que o solte.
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
        // O navegador também encerra o lock sozinho, por exemplo quando a página fica oculta.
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
