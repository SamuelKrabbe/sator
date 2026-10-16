import { Link as RouterLink } from "react-router-dom";
import { Box, Button, Flex, Grid, HStack, Link, Stack, Tabs, Text } from "@chakra-ui/react";
import { MdChevronRight } from "react-icons/md";
import { type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

// The shape a partner's and a brand's page share: breadcrumb, logo, name,
// a line of facts, the page's own actions, then tabs.
export function RecordHeader({ breadcrumbAria, parentTo, parentLabel, name, logo, facts, actions }: {
    breadcrumbAria: string;
    parentTo: string;
    parentLabel: string;
    name: string;
    logo: React.ReactNode;
    facts: React.ReactNode;
    actions: React.ReactNode;
}) {
    return (
        <Stack gap={2}>
            <HStack as="nav" aria-label={breadcrumbAria} gap={1} color="muted" textStyle="bodySm">
                <Link asChild color="primary">
                    <RouterLink to={parentTo}>{parentLabel}</RouterLink>
                </Link>
                <MdChevronRight aria-hidden="true" />
                <Text as="span" aria-current="page" truncate>{name}</Text>
            </HStack>
            <Flex align="center" gap={4} flexWrap="wrap">
                {logo}
                <Stack gap={1} flex="1 1 12rem" minW={0}>
                    <Text as="h2" textStyle="sectionTitle" color="text">{name}</Text>
                    <HStack gap={3} minW={0} flexWrap="wrap">{facts}</HStack>
                </Stack>
                <HStack gap={0} flexShrink={0}>{actions}</HStack>
            </Flex>
        </Stack>
    );
}

export function LogoButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
    return (
        <Box
            as="button"
            aria-label={label}
            onClick={onClick}
            cursor="pointer"
            borderRadius="control"
            _focusVisible={{ outline: "2px solid", outlineColor: "primary", outlineOffset: "2px" }}
        >
            {children}
        </Box>
    );
}

export function RecordTabs({ ariaLabel, tabs, value, onChange, children }: {
    ariaLabel: string;
    tabs: readonly (readonly [string, string])[];
    value: string;
    onChange: (value: string) => void;
    children: React.ReactNode;
}) {
    return (
        // Unmounted when hidden: each tab's list portals its own PageActions.
        <Tabs.Root value={value} onValueChange={(e) => onChange(e.value)} lazyMount unmountOnExit variant="line">
            <Tabs.List aria-label={ariaLabel} borderColor="border" mb={6}>
                {tabs.map(([tab, label]) => (
                    <Tabs.Trigger
                        key={tab}
                        value={tab}
                        textStyle="label"
                        color="muted"
                        _selected={{ color: "primary", "--indicator-color": "{colors.primary}" }}
                    >
                        {label}
                    </Tabs.Trigger>
                ))}
            </Tabs.List>
            {children}
        </Tabs.Root>
    );
}

export function AboutCard({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Box as="section" aria-label={title} bg="surface" border="1px solid" borderColor="border" borderRadius="surface" maxW="3xl">
            <Text as="h3" textStyle="cardTitle" color="text" px={4} pt={4}>{title}</Text>
            <Box px={4} pb={2}>{children}</Box>
        </Box>
    );
}

export function AboutRow({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <Grid
            templateColumns={{ base: "1fr", md: "minmax(0, 32%) minmax(0, 1fr)" }}
            columnGap={3}
            py={3}
            alignItems="baseline"
            _notFirst={{ borderTop: "1px solid", borderColor: "border" }}
        >
            <Text textStyle="body" color="muted">{label}</Text>
            <Box textStyle="body" color="text" minW={0}>{children}</Box>
        </Grid>
    );
}

export function Missing() {
    return <Text as="span" color="outline">—</Text>;
}

export function PlateRow({ plate, onView }: { plate: LogoPlate | undefined; onView: () => void }) {
    const { t } = useLanguage();
    return (
        <AboutRow label={t('partnerPage.logoPlate')}>
            <Flex align="center" justify="space-between" gap={2} flexWrap="wrap">
                <Text as="span">{plate === "dark" ? t('logoPreview.plateDark') : t('logoPreview.plateLight')}</Text>
                <Button size="sm" variant="ghost" color="primary" textStyle="label" onClick={onView}>
                    {t('partnerPage.viewLogo')}
                </Button>
            </Flex>
        </AboutRow>
    );
}
