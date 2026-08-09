import { Flex, Heading, Text, HStack, Image, useBreakpointValue, type FlexProps } from "@chakra-ui/react";
import { MdVerifiedUser, MdAccountCircle } from "react-icons/md";
import { ToggleTip } from "@/components/ui";
import { useAuth } from "@/features/auth";
import { useImageURL } from "@/features/images";
import { useLanguage } from "@/i18n";
import { AccountSurface } from "./AccountSurface";
import { PAGE_ACTIONS_SLOT_ID, useHeaderOverlay, usePageHeaderTitle } from "./PageHeaderContext";

declare const __APP_VERSION__: string;
declare const __APP_NAME__: string;

// Popover.Trigger asChild clones this element and passes its id, ref and
// onClick down as props — a component that drops them renders a button the
// popover never opens. Spread them onto the real button.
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
                bg={{ _light: "green.100", _dark: "green.800" }}
                color={{ _light: "green.700", _dark: "green.300" }}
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
    // Sidebar's own AccountSurface is mounted (not just CSS-hidden) whenever
    // Sidebar is, at the same `lg` cutoff — selecting the trigger in JS
    // rather than by CSS display keeps both from being open and reactive to
    // the same URL param at once. With both open, each drawer's
    // hideOthers() (@zag-js/aria-hidden) marks the other's portal container
    // aria-hidden — the two ended up hiding each other, including whichever
    // one was just clicked. Mirrors Navigation.tsx's useNavigationVariant in
    // app/.
    const isSidebarVisible = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false;
    // A HeaderActionOverlay panel is a full-row absolute overlay, not a
    // portal Ark can hideOthers() around — it visually covers the app name
    // and avatar without removing them from the tab order on its own. The
    // actions slot itself is left alone: whichever HeaderActionOverlay is
    // open already manages its own trigger/panel, and the covered siblings'
    // triggers inert themselves (see coveredByOther there).
    const { openOverlayId } = useHeaderOverlay();
    const isOverlayOpen = openOverlayId !== null;
    // 52px against a 360px viewport cannot hold app name + version + shield +
    // page title + up to three actions. Below `md` the brand block drops and
    // the header becomes an M3 top app bar: page title left, actions right.
    // The name and version stay reachable in the account drawer.
    const showBrand = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;

    return (
        <Flex
            as="header"
            position="relative"
            flexShrink={0}
            w="full"
            h="52px"
            align="center"
            justify="space-between"
            px={{ base: 4, md: 6 }}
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
                <Heading size={{ base: "sm", md: "md" }} color={{ _light: "pasture.800", _dark: "pasture.300" }} lineHeight="shorter" truncate>
                    {__APP_NAME__}
                </Heading>
                <Text
                    fontSize="2xs"
                    color={{ _light: "pasture.600", _dark: "pasture.300" }}
                    bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                    border="1px solid"
                    borderColor={{ _light: "pasture.100", _dark: "pasture.700" }}
                    borderRadius="full"
                    px={2}
                    py="1px"
                    lineHeight="taller"
                    flexShrink={0}
                >
                    v{__APP_VERSION__}
                </Text>
                {userIsSuperuser && (
                    <ToggleTip content={t('header.superuserTooltip')}>
                        <Flex
                            align="center"
                            justify="center"
                            w="22px"
                            h="22px"
                            borderRadius="full"
                            // Shield on a tonal chip, not a gold crown: this
                            // marks a permission scope, and gold reads as a
                            // paid tier Sator doesn't have.
                            bg="secondaryContainer"
                            color="onSecondaryContainer"
                            flexShrink={0}
                            cursor="pointer"
                            role="button"
                            tabIndex={0}
                            aria-label={t('header.superuserTooltip')}
                        >
                            <MdVerifiedUser size={12} />
                        </Flex>
                    </ToggleTip>
                )}
            </HStack>
            )}

            <Text
                textStyle="cardTitle"
                color="text"
                truncate
                flex="1 1 auto"
                minW={0}
                px={showBrand ? 4 : 0}
                textAlign={showBrand ? "center" : "start"}
                inert={isOverlayOpen}
                aria-hidden={isOverlayOpen || undefined}
            >
                {titleKey ? t(titleKey) : ''}
            </Text>

            <HStack gap={{ base: 1, sm: 2 }} flexShrink={0} justify="flex-end">
                <HStack id={PAGE_ACTIONS_SLOT_ID} gap={2} />
                {!isSidebarVisible && (
                    <HStack inert={isOverlayOpen} aria-hidden={isOverlayOpen || undefined}>
                        <AccountSurface trigger={<ProfileLink />} />
                    </HStack>
                )}
            </HStack>
        </Flex>
    );
}
