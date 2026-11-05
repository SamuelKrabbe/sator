import { Box, Container, Flex, HStack, Image, Separator } from '@chakra-ui/react';
import { Fragment } from 'react';
import { NAV_BAR_TOTAL_HEIGHT } from '@/constants/layout';
import { type FooterItem, useFooterItems } from '@/features/footer';
import { useNavigationVariant } from './Navigation';

// Os SVGs embutidos são cortados nestas alturas; logos enviados seguem os mesmos passos.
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
    // Bloco até o fim: um link ou imagem inline ficava numa linha de base de texto e
    // deixava o logo 6px acima do centro da placa.
    const wrapper = {
        display: "flex",
        alignItems: "center",
        minW: 0,
        // Arte de tinta clara traz seu recorte escuro; a placa compartilhada serve à tinta escura.
        ...(entry.plate === "dark" && { bg: "logoPlateDark", borderRadius: "control", px: 2, py: 1 }),
    } as const;

    if (!entry.link) return <Box {...wrapper}><FooterEntryArtwork entry={entry} /></Box>;
    return (
        // A área de toque atravessa o padding da placa até 48px sem aumentar a linha.
        <Box asChild {...wrapper} position="relative" _before={{ content: '""', position: "absolute", insetInline: 0, top: -2, bottom: -2 }}>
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
            // Só a variante barra tem uma barra fixa embaixo, então só o fundo do seu rodapé
            // precisa descer até ela.
            pb={variant === 'bar' ? `calc(${NAV_BAR_TOTAL_HEIGHT} + 1rem)` : 6}
            pt={{ base: 6, md: 8 }}
        >
            <Container
                maxW="8xl"
                mx="auto"
                px={{ base: 4, md: 8 }}
            >
                {/* O Box externo cuida do espaço vertical. Arte de tinta fixa precisa de placa clara
                    no modo escuro, uma em volta da linha: um recorte por logo parece defeito. */}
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
                            {/* Só as entradas do rodapé, na ordem da equipe; o logo do vendedor fica no painel da conta. */}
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
