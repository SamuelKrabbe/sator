import { Box, Container, Flex, HStack, Separator } from '@chakra-ui/react';
import { usePartners } from '@/features/partners';
import { NAV_BAR_TOTAL_HEIGHT } from '@/constants/layout';
import { useNavigationVariant } from './Navigation';

interface PartnerLogoProps {
    name: string;
    alt: string;
    websiteURL?: string;
}

function PartnerLogo({ name, alt, websiteURL }: PartnerLogoProps) {
    // The plate that dark mode needs is on the group, not here — see Footer.
    const logo = (
        <Box display="inline-flex" alignItems="center"><picture>
            <source media="(min-width: 80em)" srcSet={`/logos/${name}/${name}_72.svg`} />
            <source media="(min-width: 62em)" srcSet={`/logos/${name}/${name}_60.svg`} />
            <source media="(min-width: 48em)" srcSet={`/logos/${name}/${name}_50.svg`} />
            <source media="(min-width: 30em)" srcSet={`/logos/${name}/${name}_40.svg`} />
            <img
                src={`/logos/${name}/${name}_32.svg`}
                alt={alt}
                loading="lazy"
                style={{ width: "auto", objectFit: "contain" }}
            />
        </picture></Box>
    );

    // An <a> without href is inert, so render the bare logo when the partner
    // has no website configured instead of a link that silently does nothing.
    if (!websiteURL) return logo;

    return (
        <a href={websiteURL} target="_blank" rel="noopener noreferrer">
            {logo}
        </a>
    );
}

export function Footer() {
    const { partners } = usePartners();
    const variant = useNavigationVariant();

    const bassoURL = partners.find((p) =>
        p.name.toLowerCase().includes("basso")
    )?.website_url;
    const mhmURL = partners.find((p) =>
        p.name.toLowerCase().includes("mhm")
    )?.website_url;

    return (
        <Box
            as="footer"
            bg="surface"
            borderTop="1px solid"
            borderColor="border"
            mt="auto"
            // Only the bar variant has a fixed nav bar underneath, so only it
            // needs the footer's own background to run down to clear it —
            // otherwise the page bg shows between the footer and the bar.
            pb={variant === 'bar' ? `calc(${NAV_BAR_TOTAL_HEIGHT} + 1rem)` : 6}
            pt={{ base: 6, md: 8 }}
        >
            <Container
                maxW="8xl"
                mx="auto"
                px={{ base: 4, md: 8 }}
            >
                {/* Vertical spacing lives on the outer Box (pt/pb) only —
                    doubling it here as well grew the footer with no visual
                    benefit. */}
                {/* Partner artwork is fixed dark ink that cannot be
                    recoloured, so dark mode needs a light plate under it. One
                    plate around the pair, not one per logo: two separate patches
                    of different widths read as a defect, a single panel reads as
                    a credit card. Light mode needs no plate — the surface is
                    already light — but keeps the padding so both modes hold the
                    same footprint. */}
                <Flex justify="center">
                    <HStack
                        justify="center"
                        align="center"
                        gap={{ base: 6, md: 8 }}
                        bg="brandPlate"
                        borderRadius="surface"
                        px={4}
                        py={2}
                    >
                        <PartnerLogo name="mhm" alt="MHM Logo" websiteURL={mhmURL} />
                        <Separator
                            orientation="vertical"
                            h={{ base: "24px", sm: "32px", md: "40px", lg: "48px", xl: "58px" }}
                            borderColor="onBrandPlate"
                        />
                        <PartnerLogo name="basso" alt="Basso Pancotte Logo" websiteURL={bassoURL} />
                    </HStack>
                </Flex>
            </Container>
        </Box>
    );
}
