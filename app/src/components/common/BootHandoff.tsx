import { useEffect } from 'react'

// O overlay de boot continua o splash do SO, então some depois do primeiro commit do React.
// Fica sob o Provider para a superfície do app já estar pintada por baixo do fade.
export function BootHandoff() {
    useEffect(() => {
        const boot = document.getElementById('boot')
        if (!boot) return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            boot.remove()
            return
        }
        const done = () => boot.remove()
        boot.addEventListener('transitionend', done, { once: true })
        // transitionend nunca dispara numa aba em segundo plano; sem isto o overlay
        // ficaria para sempre sobre um app funcionando.
        const fallback = window.setTimeout(done, 600)
        requestAnimationFrame(() => boot.setAttribute('data-leaving', 'true'))
        return () => window.clearTimeout(fallback)
    }, [])
    return null
}
