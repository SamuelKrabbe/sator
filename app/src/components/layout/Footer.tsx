import { Box, Container, Flex, HStack, Image, Separator } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { useAuth } from '@/features/auth';
import { useImageURL } from '@/features/images';
import type { PartnerResponse } from '@/features/partners';
import { BASSO_WEBSITE_URL, MHM_WEBSITE_URL } from '@/constants/credits';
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

    return <WebsiteLink url={websiteURL}>{logo}</WebsiteLink>;
}

// An <a> without href is inert, so render the bare logo when the partner
// has no website configured instead of a link that silently does nothing.
function WebsiteLink({ url, children }: { url?: string; children: ReactNode }) {
    if (!url) return <>{children}</>;
    return (
        <a href={url} target="_blank" rel="noopener noreferrer">
            {children}
        </a>
    );
}

const LOGO_SEPARATOR_H = { base: "24px", sm: "32px", md: "40px", lg: "48px", xl: "58px" };

// Credits, not stores: a Basso rep's footer must not show Basso twice.
function isCredit(name: string): boolean {
    const n = name.toLowerCase();
    return n.includes("basso") || n.includes("mhm");
}

// Renders nothing until the logo resolves, separator included.
function StoreLogo({ partner }: { partner: PartnerResponse }) {
    const { url } = useImageURL(partner.logo_image_id);
    if (!url) return null;
    const dark = partner.logo_plate === "dark";
    return (
        <>
            <Separator orientation="vertical" h={LOGO_SEPARATOR_H} borderColor="onLogoPlate" />
            {/* Uploaded artwork is fixed ink: a light wordmark needs its own dark
                patch inside the strip's plate. */}
            <WebsiteLink url={partner.website_url}>
                <Flex
                    data-plate={dark ? "dark" : "light"}
                    align="center"
                    bg={dark ? "logoPlateDark" : undefined}
                    borderRadius="control"
                    px={dark ? 2 : 0}
                    py={dark ? 1 : 0}
                    h={{ base: "32px", sm: "40px", md: "50px", lg: "60px", xl: "72px" }}
                >
                    <Image src={url} alt={partner.name} maxH="full" w="auto" objectFit="contain" />
                </Flex>
            </WebsiteLink>
        </>
    );
}

export function Footer() {
    const { partner } = useAuth();
    const variant = useNavigationVariant();

    return (
        <Box
            as="footer"
            bg="surface"
            borderTop="1px solid"
            borderColor="border"
            mt="auto"
            // Only the bar variant has a fixed bar under it, so only its footer background has
            // to run down to meet it.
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
                        bg="logoPlate"
                        borderRadius="surface"
                        px={4}
                        py={2}
                    >
                        <PartnerLogo name="mhm" alt="MHM Logo" websiteURL={MHM_WEBSITE_URL} />
                        {partner && !isCredit(partner.name) && <StoreLogo partner={partner} />}
                        <Separator
                            orientation="vertical"
                            h={LOGO_SEPARATOR_H}
                            borderColor="onLogoPlate"
                        />
                        <PartnerLogo name="basso" alt="Basso Pancotte Logo" websiteURL={BASSO_WEBSITE_URL} />
                    </HStack>
                </Flex>
            </Container>
        </Box>
    );
}
