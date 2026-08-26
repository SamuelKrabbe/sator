import { useEffect } from 'react'

// index.html's boot overlay continues the OS splash, so it outlives React's first
// commit and leaves by a fade rather than a swap. Render it under Provider, so the
// app's own surface is already painted underneath when the fade starts.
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
        // transitionend never fires on a backgrounded tab; without this the overlay
        // would sit over a working app forever.
        const fallback = window.setTimeout(done, 600)
        requestAnimationFrame(() => boot.setAttribute('data-leaving', 'true'))
        return () => window.clearTimeout(fallback)
    }, [])
    return null
}
