import { useEffect } from 'react'

// The boot overlay continues the OS splash, so it fades out after React's first commit.
// Render it under Provider, so the app's surface is already painted beneath the fade.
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
