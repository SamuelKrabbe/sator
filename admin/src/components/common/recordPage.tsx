import { Link as RouterLink } from "react-router-dom";
import { Box, Button, Flex, Grid, HStack, IconButton, Stack, Tabs, Text, useBreakpointValue } from "@chakra-ui/react";
import { MdArrowBack, MdEdit } from "react-icons/md";
import { type CardAction, CardActions } from "./CardActions";
import { type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";
import { touchTarget } from "@/theme/density";

/** A partir de lg não há seta na app bar, então subir é um botão com rótulo: um link de
    breadcrumb sozinho parecia legenda e as pessoas se perdiam. */
export function BackLink({ to, label }: { to: string; label: string }) {
    const { t } = useLanguage();
    const show = useBreakpointValue({ base: false, lg: true }, { ssr: false }) ?? false;
    if (!show) return null;
    return (
        <Button asChild size="sm" variant="ghost" color="primary" textStyle="label" alignSelf="flex-start" ms={-3} aria-label={t('common.backTo', { page: label })}>
            <RouterLink to={to}><MdArrowBack aria-hidden="true" />{label}</RouterLink>
        </Button>
    );
}

/** O formato que as páginas de parceiro e de marca dividem: voltar, logo, nome, uma linha de
    fatos, as ações da página e as abas. */
export function RecordHeader({ parentTo, parentLabel, name, logo, facts, actions }: {
    parentTo: string;
    parentLabel: string;
    name: string;
    logo?: React.ReactNode;
    facts: React.ReactNode;
    actions: React.ReactNode;
}) {
    return (
        <Stack gap={2}>
            <BackLink to={parentTo} label={parentLabel} />
            {/* Uma linha em 360: ali as ações são ícones, então nome e ações nunca quebram separados. */}
            <Flex align="flex-start" gap={{ base: 3, md: 4 }}>
                {logo}
                <Stack gap={1} flex="1" minW={0}>
                    {/* Nomes próprios: um tradutor de página transformou "Ponto Alto" em "High Point". */}
                    <Text as="h2" textStyle="sectionTitle" color="text" translate="no">{name}</Text>
                    <HStack gap={3} minW={0} flexWrap="wrap">{facts}</HStack>
                </Stack>
                <HStack gap={0} flexShrink={0}>{actions}</HStack>
            </Flex>
        </Stack>
    );
}

/** Abaixo de md um botão com rótulo tira a linha do nome, então vira um lápis do tamanho do ⋮.
    Toda edição numa página de registro tem o mesmo visual, inclusive a de uma seção. */
export function EditAction({ label, onEdit, disabled }: { label: string; onEdit: () => void; disabled?: boolean }) {
    const isWide = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false;
    return isWide ? (
        <Button size="sm" variant="outline" borderColor="outline" color="primary" textStyle="label" disabled={disabled} onClick={onEdit}>
            {label}
        </Button>
    ) : (
        <IconButton
            size="xs"
            {...touchTarget("xs")}
            variant="ghost"
            color="muted"
            borderRadius="control"
            aria-label={label}
            _hover={{ color: "onPrimaryContainer", bg: "primaryContainer" }}
            disabled={disabled}
            onClick={onEdit}
        >
            <MdEdit />
        </IconButton>
    );
}

export function RecordActions({ editLabel, onEdit, menu }: {
    editLabel: string;
    onEdit: () => void;
    menu: CardAction[];
}) {
    return (
        <>
            <EditAction label={editLabel} onEdit={onEdit} />
            <CardActions actions={menu} />
        </>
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
        // Desmontado quando oculto: a lista de cada aba faz portal do próprio PageActions.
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
        <Box as="section" aria-label={title} bg="surface" border="1px solid" borderColor="border" borderRadius="surface">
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
