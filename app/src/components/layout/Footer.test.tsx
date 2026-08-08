import { render, screen } from '@testing-library/react'
import { ChakraProvider } from '@chakra-ui/react'
import { describe, expect, it, vi } from 'vitest'
import type { PartnerResponse } from '@/features/partners'
import { Footer } from '@/components/layout/Footer'
import { system } from '@/theme'

const { usePartnersMock, useNavigationVariantMock } = vi.hoisted(() => ({
    usePartnersMock: vi.fn(),
    useNavigationVariantMock: vi.fn(),
}))

vi.mock('@/features/partners', () => ({ usePartners: usePartnersMock }))
vi.mock('@/components/layout/Navigation', () => ({ useNavigationVariant: useNavigationVariantMock }))
function partner(name: string, website_url?: string): PartnerResponse {
    return {
        id: name,
        name,
        slug: name.toLowerCase(),
        logo_image_id: '',
        website_url,
        is_active: true,
        created_at: '',
        updated_at: '',
    }
}

function renderFooter(partners: PartnerResponse[]) {
    usePartnersMock.mockReturnValue({ partners })
    useNavigationVariantMock.mockReturnValue('bar')
    render(
        <ChakraProvider value={system}>
            <Footer />
        </ChakraProvider>,
    )
}

describe('Footer partner logos', () => {
    it('links each logo to its partner website when configured', () => {
        renderFooter([
            partner('MHM Agro Tecnologias', 'https://mhm.example'),
            partner('Basso Pancotte', 'https://basso.example'),
        ])

        expect(screen.getByAltText('MHM Logo').closest('a')).toHaveAttribute(
            'href',
            'https://mhm.example',
        )
        expect(screen.getByAltText('Basso Pancotte Logo').closest('a')).toHaveAttribute(
            'href',
            'https://basso.example',
        )
    })

    it('renders logos without an anchor when the partner has no website', () => {
        renderFooter([partner('MHM Agro Tecnologias'), partner('Basso Pancotte')])

        expect(screen.getByAltText('MHM Logo').closest('a')).toBeNull()
        expect(screen.getByAltText('Basso Pancotte Logo').closest('a')).toBeNull()
    })

    it('renders logos without an anchor when no partners are loaded', () => {
        renderFooter([])

        expect(screen.getByAltText('MHM Logo').closest('a')).toBeNull()
        expect(screen.getByAltText('Basso Pancotte Logo').closest('a')).toBeNull()
    })
})

describe('Footer bottom padding', () => {
    // The bar variant is the only one with a fixed nav bar underneath the
    // footer, so it's the only one whose bottom padding has to clear it —
    // asserted by the safe-area calc, not the pixel value the theme owns.
    it('clears the fixed nav bar in the bar variant', () => {
        usePartnersMock.mockReturnValue({ partners: [] })
        useNavigationVariantMock.mockReturnValue('bar')
        render(
            <ChakraProvider value={system}>
                <Footer />
            </ChakraProvider>,
        )

        expect(getComputedStyle(screen.getByRole('contentinfo')).paddingBottom).toContain('env(safe-area-inset-bottom)')
    })

    it.each(['rail', 'drawer'] as const)('does not add nav-bar clearance in the %s variant', (variant) => {
        usePartnersMock.mockReturnValue({ partners: [] })
        useNavigationVariantMock.mockReturnValue(variant)
        render(
            <ChakraProvider value={system}>
                <Footer />
            </ChakraProvider>,
        )

        expect(getComputedStyle(screen.getByRole('contentinfo')).paddingBottom).not.toContain('env(safe-area-inset-bottom)')
    })
})
