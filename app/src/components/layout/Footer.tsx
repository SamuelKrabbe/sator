import { Box, Container, Flex, HStack, Image, Separator } from '@chakra-ui/react';
import { Fragment } from 'react';
import { NAV_BAR_TOTAL_HEIGHT } from '@/constants/layout';
import { type FooterItem, useFooterItems } from '@/features/footer';
import { useNavigationVariant } from './Navigation';

// The bundled SVGs are cut at these heights; uploaded logos follow the same steps.
const LOGO_H = { base: "32px", sm: "40px", md: "50px", lg: "60px", xl: "72px" };
const LOGO_SEPARATOR_H = { base: "24px", sm: "32px", md: "40px", lg: "48px", xl: "58px" };

function FooterEntryArtwork({ entry }: { entry: FooterItem }) {
    const name = entry.bundled;
    if (!name) {
        return <Image src={entry.logo} alt={entry.name} display="block" h={LOGO_H} w="auto" maxW="full" objectFit="contain" />;
    }
    return (
        <picture style={{ display: "contents" }}>
            <source media="(min-width: 80em)" srcSet={`/logos/${name}/${name}_72.svg`} />
            <source media="(min-width: 62em)" srcSet={`/logos/${name}/${name}_60.svg`} />
            <source media="(min-width: 48em)" srcSet={`/logos/${name}/${name}_50.svg`} />
            <source media="(min-width: 30em)" srcSet={`/logos/${name}/${name}_40.svg`} />
            <img
                src={`/logos/${name}/${name}_32.svg`}
                alt={entry.name}
                loading="lazy"
                style={{ display: "block", width: "auto", maxWidth: "100%", objectFit: "contain" }}
            />
        </picture>
    );
}

function FooterEntryLogo({ entry }: { entry: FooterItem }) {
    // Block-level all the way down: an inline link or image sat on a text baseline
    // and left the logo 6px above the plate's centre.
    const wrapper = {
        display: "flex",
        alignItems: "center",
        minW: 0,
        // Light-ink artwork brings its own dark patch; the shared plate suits dark ink.
        ...(entry.plate === "dark" && { bg: "logoPlateDark", borderRadius: "control", px: 2, py: 1 }),
    } as const;

    if (!entry.link) return <Box {...wrapper}><FooterEntryArtwork entry={entry} /></Box>;
    return (
        <Box asChild {...wrapper}>
            <a href={entry.link} target="_blank" rel="noopener noreferrer"><FooterEntryArtwork entry={entry} /></a>
        </Box>
    );
}

export function Footer() {
    const variant = useNavigationVariant();
    const entries = useFooterItems();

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
                {/* Logo artwork is fixed ink that cannot be recoloured, so dark
                    mode needs a light plate under it. One plate around the row, not
                    one per logo: separate patches of different widths read as a
                    defect, a single panel reads as a logo card. Light mode needs
                    no plate — the surface is already light — but keeps the padding
                    so both modes hold the same footprint. */}
                {entries && (
                    <Flex justify="center">
                        <HStack
                            data-footer-plate
                            justify="center"
                            align="center"
                            gap={{ base: entries.length > 2 ? 3 : 6, md: 8 }}
                            minW={0}
                            maxW="full"
                            bg="logoPlate"
                            borderRadius="surface"
                            px={4}
                            py={2}
                        >
                            {/* Footer entries only, in staff's order; the seller's logo is in the account panel. */}
                            {entries.map((entry, i) => (
                                <Fragment key={entry.id}>
                                    {i > 0 && (
                                        <Separator orientation="vertical" h={LOGO_SEPARATOR_H} borderColor="onLogoPlate" />
                                    )}
                                    <FooterEntryLogo entry={entry} />
                                </Fragment>
                            ))}
                        </HStack>
                    </Flex>
                )}
            </Container>
        </Box>
    );
}
