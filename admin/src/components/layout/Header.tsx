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
                <Heading textStyle="cardTitle" color="primary" truncate>
                    {__APP_NAME__}
                </Heading>
                <Text
                    textStyle="label"
                    color="onPrimaryContainer"
                    bg="primaryContainer"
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
                            // A shield on a tonal chip, not a crown: this marks a permission scope, and gold
                            // reads as a paid tier Sator does not have.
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
                as="h1"
                textStyle="sectionTitle"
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
