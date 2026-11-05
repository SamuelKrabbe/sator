import { render, screen } from '@testing-library/react'
import { ChakraProvider } from '@chakra-ui/react'
import { describe, expect, it, vi } from 'vitest'
import type { FooterItem } from '@/features/footer'
import { Footer } from '@/components/layout/Footer'
import { system } from '@/theme'

const { useFooterItemsMock, useNavigationVariantMock } = vi.hoisted(() => ({
    useFooterItemsMock: vi.fn(),
    useNavigationVariantMock: vi.fn(),
}))

vi.mock('@/features/footer', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useFooterItems: useFooterItemsMock,
}))
vi.mock('@/components/layout/Navigation', () => ({ useNavigationVariant: useNavigationVariantMock }))

async function renderFooter({ entries, variant = 'bar' }: {
    entries?: FooterItem[] | null
    variant?: 'bar' | 'rail'
} = {}) {
    const { BUNDLED_FOOTER_ITEMS } = await import('@/features/footer')
    useFooterItemsMock.mockReturnValue(entries === undefined ? BUNDLED_FOOTER_ITEMS : entries)
    useNavigationVariantMock.mockReturnValue(variant)
    render(
        <ChakraProvider value={system}>
            <Footer />
        </ChakraProvider>,
    )
}

describe('Footer footer entries', () => {
    it('falls back to Basso then MHM, each linked to its site', async () => {
        await renderFooter()
        expect(screen.getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual(['Basso Pancotte', 'MHM'])
        expect(screen.getByAltText('Basso Pancotte').closest('a')).toHaveAttribute('href', 'https://bassopancotte.com.br')
        expect(screen.getByAltText('MHM').closest('a')).toHaveAttribute('href', 'https://www.instagram.com/mhmagro/')
        expect(screen.getAllByRole('separator')).toHaveLength(1)
    })

    it('draws the configured footer entries in order, from their cached logos', async () => {
        await renderFooter({
            entries: [
                { id: 'a', name: 'Acme', logo: 'data:image/png;base64,QQ==', plate: 'light', link: 'https://acme.example' },
                { id: 'b', name: 'Beta', logo: 'data:image/png;base64,Qg==', plate: 'dark' },
                { id: 'c', name: 'Gama', logo: 'data:image/png;base64,Qw==', plate: 'light' },
            ],
        })

        const imgs = screen.getAllByRole('img')
        expect(imgs.map((i) => i.getAttribute('alt'))).toEqual(['Acme', 'Beta', 'Gama'])
        expect(imgs[0]).toHaveAttribute('src', 'data:image/png;base64,QQ==')
        expect(imgs[0].closest('a')).toHaveAttribute('href', 'https://acme.example')
        // Uma entrada sem site não é um link morto.
        expect(imgs[1].closest('a')).toBeNull()
        expect(screen.getAllByRole('separator')).toHaveLength(2)
    })

    it('draws no logo while the footer entries are still being read', async () => {
        await renderFooter({ entries: null })
        expect(screen.queryAllByRole('img')).toHaveLength(0)
        expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    })
})

describe('Footer bottom padding', () => {
    // Só a variante barra tem uma barra fixa a liberar, verificado pelo calc de safe-area
    // e não pelo valor em pixel do tema.
    it('clears the fixed nav bar in the bar variant', async () => {
        await renderFooter()

        expect(getComputedStyle(screen.getByRole('contentinfo')).paddingBottom).toContain('env(safe-area-inset-bottom)')
    })

    it.each(['rail'] as const)('does not add nav-bar clearance in the %s variant', async (variant) => {
        await renderFooter({ variant })

        expect(getComputedStyle(screen.getByRole('contentinfo')).paddingBottom).not.toContain('env(safe-area-inset-bottom)')
    })
})
