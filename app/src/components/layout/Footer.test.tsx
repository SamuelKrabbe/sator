import { render, screen } from '@testing-library/react'
import { ChakraProvider } from '@chakra-ui/react'
import { describe, expect, it, vi } from 'vitest'
import type { PartnerResponse } from '@/features/partners'
import { Footer } from '@/components/layout/Footer'
import { system } from '@/theme'

const { useAuthMock, useImageURLMock, useNavigationVariantMock } = vi.hoisted(() => ({
    useAuthMock: vi.fn(),
    useImageURLMock: vi.fn(),
    useNavigationVariantMock: vi.fn(),
}))

vi.mock('@/features/auth', () => ({ useAuth: useAuthMock }))
vi.mock('@/features/images', () => ({ useImageURL: useImageURLMock }))
vi.mock('@/components/layout/Navigation', () => ({ useNavigationVariant: useNavigationVariantMock }))

function renderFooter({ partner = null, url = null, variant = 'bar' }: {
    partner?: Partial<PartnerResponse> | null
    url?: string | null
    variant?: 'bar' | 'rail'
} = {}) {
    useAuthMock.mockReturnValue({ partner })
    useImageURLMock.mockReturnValue({ url, isLoading: false })
    useNavigationVariantMock.mockReturnValue(variant)
    render(
        <ChakraProvider value={system}>
            <Footer />
        </ChakraProvider>,
    )
}

describe('Footer credits', () => {
    it('links MHM and Basso without fetching any partner list', () => {
        renderFooter()
        expect(screen.getByAltText('MHM Logo').closest('a')).toHaveAttribute('href', 'https://www.instagram.com/mhmagro/')
        expect(screen.getByAltText('Basso Pancotte Logo').closest('a')).toHaveAttribute('href', 'https://bassopancotte.com.br')
    })
})

describe('Footer bottom padding', () => {
    // Only the bar variant has a fixed bar to clear, asserted by the safe-area calc
    // rather than the theme's pixel value.
    it('clears the fixed nav bar in the bar variant', () => {
        renderFooter()

        expect(getComputedStyle(screen.getByRole('contentinfo')).paddingBottom).toContain('env(safe-area-inset-bottom)')
    })

    it.each(['rail'] as const)('does not add nav-bar clearance in the %s variant', (variant) => {
        renderFooter({ variant })

        expect(getComputedStyle(screen.getByRole('contentinfo')).paddingBottom).not.toContain('env(safe-area-inset-bottom)')
    })
})

describe('Footer store slot', () => {
    const store = (overrides: Partial<PartnerResponse>) =>
        ({ id: 'p', slug: 'p', logo_image_id: 'img', is_active: true, created_at: '', updated_at: '', ...overrides })

    it('shows the store between MHM and Basso', () => {
        renderFooter({ partner: store({ name: 'Vetmais', logo_plate: 'light' }), url: 'blob:vetmais' })
        const alts = screen.getAllByRole('img').map((i) => i.getAttribute('alt'))
        expect(alts).toEqual(['MHM Logo', 'Vetmais', 'Basso Pancotte Logo'])
    })

    it('links the store logo to the website saved in admin', () => {
        renderFooter({ partner: store({ name: 'Vetmais', website_url: 'https://vetmais.com.br' }), url: 'blob:vetmais' })
        expect(screen.getByAltText('Vetmais').closest('a')).toHaveAttribute('href', 'https://vetmais.com.br')
    })

    it('leaves the store logo unlinked without a website', () => {
        renderFooter({ partner: store({ name: 'Vetmais' }), url: 'blob:vetmais' })
        expect(screen.getByAltText('Vetmais').closest('a')).toBeNull()
    })

    it('omits the store slot when the seller is Basso', () => {
        renderFooter({ partner: store({ name: 'Basso Pancotte' }), url: 'blob:basso' })
        expect(screen.getAllByRole('img')).toHaveLength(2)
    })

    it('puts a dark-plate store logo on its own dark patch', () => {
        renderFooter({ partner: store({ name: 'Germano', logo_plate: 'dark' }), url: 'blob:g' })
        expect(screen.getByAltText('Germano').parentElement).toHaveAttribute('data-plate', 'dark')
    })

    // A separator with nothing after it reads as a broken strip.
    it('shows only the credits and one separator while the logo URL is unresolved', () => {
        renderFooter({ partner: store({ name: 'Vetmais' }), url: null })
        expect(screen.getAllByRole('img')).toHaveLength(2)
        expect(screen.getAllByRole('separator')).toHaveLength(1)
    })
})
