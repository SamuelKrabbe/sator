import { Flex, Heading, IconButton, Text, HStack, Image, useBreakpointValue, type FlexProps } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import { MdArrowBack, MdVerifiedUser, MdAccountCircle } from "react-icons/md";
import { ToggleTip } from "@/components/ui";
import { useAuth } from "@/features/auth";
import { useImageURL } from "@/features/images";
import { useLanguage } from "@/i18n";
import { AccountSurface } from "./AccountSurface";
import { PAGE_ACTIONS_SLOT_ID, useHeaderOverlay, usePageHeaderBack, usePageHeaderTitle } from "./PageHeaderContext";

declare const __APP_NAME__: string;

// Popover.Trigger asChild passa id, ref e onClick como props: um filho que os descarta não abre nada.
function ProfileLink({ ref, ...props }: FlexProps & { ref?: React.Ref<HTMLDivElement> }) {
    const { t } = useLanguage();
    const { user } = useAuth();
    const { url: avatarUrl } = useImageURL(user?.avatar_image_id);

    return (
        <Flex
            as="button"
            ref={ref}
            aria-label={t('account.trigger')}
            align="center"
            justify="center"
            boxSize="44px"
            flexShrink={0}
            cursor="pointer"
            {...props}
        >
            {/* O botão tem o alvo de 44px; o círculo fica menor para
                 não dominar um header de 52px. */}
            <Flex
                align="center"
                justify="center"
                boxSize="36px"
                borderRadius="full"
                overflow="hidden"
                bg="primaryContainer"
                color="onPrimaryContainer"
            >
                {avatarUrl ? (
                    <Image src={avatarUrl} alt={user?.name ?? user?.email ?? "Avatar"} w="full" h="full" objectFit="cover" />
                ) : (
                    <MdAccountCircle size={18} />
                )}
            </Flex>
        </Flex>
    );
}

export function Header() {
    const { t } = useLanguage();
    const { userIsSuperuser } = useAuth();
    const titleKey = usePageHeaderTitle();
    const backTo = usePageHeaderBack();
    // Escolhido em JS, não em CSS: duas superfícies montadas reagem ao param da URL, e o
    // hideOthers() de cada drawer marca o outro aria-hidden.
    const isSidebarVisible = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false;
    // O painel cobre o nome e o avatar sem tirá-los da ordem de Tab, então ficam inert aqui. O slot
    // de ações cuida de si.
    const { openOverlayId } = useHeaderOverlay();
    const isOverlayOpen = openOverlayId !== null;
    // 52px não comportam o bloco da marca e até três ações antes de lg: em 768 o nome virava "D…".
    // Abaixo de lg isto é uma top app bar M3.
    const showBrand = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false;

    return (
        <Flex
            as="header"
            position="relative"
            flexShrink={0}
            w="full"
            // Um notch aumenta a linha de 52px pela altura: content-box com w="full" somava o inset dos
            // dois lados e cortava o avatar na borda direita.
            h="calc(52px + env(safe-area-inset-top))"
            align="center"
            justify="space-between"
            px={{ base: 4, md: 6 }}
            pt="env(safe-area-inset-top)"
            bg="surface"
            borderBottom="1px solid"
            borderColor="border"
            zIndex="docked"
        >
            {showBrand && (
            <HStack
                gap={{ base: 1, sm: 2 }}
                align="center"
                minW={0}
                flex="0 1 auto"
                overflow="hidden"
                inert={isOverlayOpen}
                aria-hidden={isOverlayOpen || undefined}
            >
                <Heading textStyle="cardTitle" color="primary" truncate>
                    {__APP_NAME__}
                </Heading>
                {userIsSuperuser && (
                    <ToggleTip content={t('header.superuserTooltip')}>
                        {/* Um botão de verdade: um div role="button" recebe foco mas ignora Enter e Espaço. */}
                        <Flex
                            as="button"
                            align="center"
                            justify="center"
                            w="22px"
                            h="22px"
                            borderRadius="full"
                            // Um escudo num chip tonal, não uma coroa: marca um escopo de permissão, e dourado parece um
                            // plano pago que o Sator não tem.
                            bg="secondaryContainer"
                            color="onSecondaryContainer"
                            flexShrink={0}
                            cursor="pointer"
                            aria-label={t('header.superuserTooltip')}
                        >
                            <MdVerifiedUser size={12} />
                        </Flex>
                    </ToggleTip>
                )}
            </HStack>
            )}

            {/* Página de detalhe M3 no celular: subir vai à lista pai, que a sidebar e o breadcrumb
                 levam a partir de lg. Link, não history.back(): uma URL compartilhada não tem histórico. */}
            {backTo && !showBrand && (
                <IconButton
                    asChild
                    variant="ghost"
                    color="text"
                    borderRadius="full"
                    boxSize="44px"
                    ms={-3}
                    me={1}
                    flexShrink={0}
                    aria-label={t('common.back')}
                    inert={isOverlayOpen}
                >
                    <RouterLink to={backTo}><MdArrowBack /></RouterLink>
                </IconButton>
            )}

            {/* A partir de lg a sidebar nomeia a página; o h1 segue sendo o primeiro heading
                 para leitor de tela. */}
            <Text
                as="h1"
                textStyle="sectionTitle"
                color="text"
                truncate
                srOnly={showBrand}
                flex="1 1 auto"
                minW={0}
                textAlign="start"
                inert={isOverlayOpen}
                aria-hidden={isOverlayOpen || undefined}
            >
                {titleKey ? t(titleKey) : ''}
            </Text>

            <HStack gap={{ base: 1, sm: 2 }} flexShrink={0} justify="flex-end">
                {/* 4px abaixo de sm: as quatro ações de Códigos deixavam "Códigos" 15px curto em 360. */}
                <HStack id={PAGE_ACTIONS_SLOT_ID} gap={{ base: 1, sm: 2 }} />
                {!isSidebarVisible && (
                    <HStack inert={isOverlayOpen} aria-hidden={isOverlayOpen || undefined}>
                        <AccountSurface trigger={<ProfileLink />} />
                    </HStack>
                )}
            </HStack>
        </Flex>
    );
}
