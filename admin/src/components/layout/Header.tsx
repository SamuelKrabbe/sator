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

// Popover.Trigger asChild passes id, ref and onClick as props: a child that drops
// them opens nothing.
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
            {...props}
        >
            {/* The button owns the 44px target; the circle stays smaller so it
                does not dominate a 52px header. */}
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
    // Selected in JS, not CSS: two mounted surfaces both react to the URL param, and
    // each drawer's hideOthers() marks the other aria-hidden.
    const isSidebarVisible = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false;
    // The panel covers the name and avatar without removing them from the tab order,
    // so they are inerted here. The actions slot manages itself.
    const { openOverlayId } = useHeaderOverlay();
    const isOverlayOpen = openOverlayId !== null;
    // 52px cannot hold the brand block and up to three actions until lg — at 768 the
    // name truncated to "D…". Below lg this is an M3 top app bar.
    const showBrand = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false;

    return (
        <Flex
            as="header"
            position="relative"
            flexShrink={0}
            w="full"
            // A notched phone must grow the 52px row, not eat into it — but in the
            // height, never via content-box: with w="full" that added px on both
            // sides and clipped the avatar off the right edge.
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
                        {/* A real button: a role="button" div takes focus but ignores Enter and Space. */}
                        <Flex
                            as="button"
                            align="center"
                            justify="center"
                            w="22px"
                            h="22px"
                            borderRadius="full"
                            // A shield on a tonal chip, not a crown: this marks a permission scope, and gold
                            // reads as a paid tier Sator does not have.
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

            {/* M3's phone detail page: up goes to the parent list, which the sidebar and
                breadcrumb carry from lg. A link, not history.back(): a shared URL has no history. */}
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

            {/* From lg the sidebar names the page; the h1 stays the first heading for a
                screen reader. */}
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
                {/* 4px below sm: Códigos' four actions left "Códigos" 15px short at 360. */}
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
