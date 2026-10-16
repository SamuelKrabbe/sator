import { useState } from "react";
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Box, Button, Flex, Grid, HStack, Link, Stack, Tabs, Text } from "@chakra-ui/react";
import { MdChevronRight, MdSearchOff } from "react-icons/md";
import { CardActions, EmptyState, ErrorState, LoadingState, LogoPreviewDialog } from "@/components/common";
import { toaster } from "@/components/ui";
// Direct path: the layout barrel re-exports AccountSurface, which reaches pages again.
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { usePartners } from "@/features/partners/context";
import { useImageURLs } from "@/features/images";
import { type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";
import { BrandsGridContent } from "./BrandsGrid";
import { CodesGridContent } from "./CodesGrid";
import { PartnerLogo, StatusChip } from "./PartnersList";
import { siteLabel } from "./format";
import { usePartnerActions } from "./usePartnerActions";

const TABS = ["overview", "brands", "codes"] as const;
type Tab = (typeof TABS)[number];

function AboutRow({ label, children }: { label: string; children: React.ReactNode }) {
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

export function PartnerPage() {
    usePageHeader('pageTitles.partners');
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { t } = useLanguage();
    const { partners, allBrands, allCodes, isLoading, error, update, refetch } = usePartners();
    const { isActive, openEdit, menuActions, dialogs } = usePartnerActions({
        onDeleted: () => navigate("/partners", { replace: true }),
    });
    const [previewOpen, setPreviewOpen] = useState(false);
    const partner = partners.find((p) => p.id === id) ?? null;
    const { urls, isResolving } = useImageURLs([partner?.logo_image_id]);

    const param = searchParams.get("tab");
    const tab: Tab = TABS.includes(param as Tab) ? (param as Tab) : "overview";
    // Replace, not push: Back leaves the partner instead of walking its tabs, and
    // switching drops the last tab's filters with the rest of the query.
    const selectTab = (next: string) => setSearchParams(next === "overview" ? {} : { tab: next }, { replace: true });

    const handlePlateChange = async (plate: LogoPlate) => {
        if (!partner) return;
        try {
            await update(partner.id, { logo_plate: plate });
            refetch();
        } catch {
            toaster.create({
                title: t('partners.updateErrorToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        }
    };

    if (isLoading) return <LoadingState rows={4} columns={["136px", "1fr"]} />;
    if (error) return <ErrorState message={t('partners.loadError')} onRetry={refetch} />;

    if (!partner) {
        return (
            <EmptyState
                icon={MdSearchOff}
                title={t('partnerPage.notFoundTitle')}
                description={t('partnerPage.notFoundBody')}
                action={{ label: t('partnerPage.backToList'), onClick: () => navigate("/partners") }}
            />
        );
    }

    const brandCount = allBrands.filter((b) => b.partner_id === partner.id).length;
    const codeCount = allCodes.filter((c) => c.partner_id === partner.id).length;
    const active = isActive(partner);

    return (
        <>
            <Stack gap={6} maxW="6xl" mx="auto" w="full">
                <Stack gap={2}>
                    <HStack as="nav" aria-label={t('partnerPage.breadcrumbAria')} gap={1} color="muted" textStyle="bodySm">
                        <Link asChild color="primary">
                            <RouterLink to="/partners">{t('pageTitles.partners')}</RouterLink>
                        </Link>
                        <MdChevronRight aria-hidden="true" />
                        <Text as="span" aria-current="page" truncate>{partner.name}</Text>
                    </HStack>
                    <Flex align="center" gap={4} flexWrap="wrap">
                        <Box
                            as="button"
                            aria-label={t('logoPreview.openAria', { name: partner.name })}
                            onClick={() => setPreviewOpen(true)}
                            cursor="pointer"
                            borderRadius="control"
                            _focusVisible={{ outline: "2px solid", outlineColor: "primary", outlineOffset: "2px" }}
                        >
                            <PartnerLogo partner={partner} url={urls[partner.logo_image_id]} isResolving={isResolving(partner.logo_image_id)} size="lg" />
                        </Box>
                        <Stack gap={1} flex="1 1 12rem" minW={0}>
                            <Text as="h2" textStyle="sectionTitle" color="text">{partner.name}</Text>
                            <HStack gap={3} minW={0}>
                                <StatusChip partnerId={partner.id} active={active} />
                                {partner.website_url && (
                                    <Link href={partner.website_url} target="_blank" rel="noopener noreferrer" color="primary" textStyle="body"
                                        display="block" minW={0} truncate>
                                        {siteLabel(partner.website_url)}
                                    </Link>
                                )}
                            </HStack>
                        </Stack>
                        <HStack gap={0} flexShrink={0}>
                            <Button
                                size="sm" variant="outline" borderColor="outline" color="primary" textStyle="label"
                                onClick={() => openEdit(partner)}
                            >
                                {t('partners.editAria')}
                            </Button>
                            <CardActions actions={menuActions(partner, { withEdit: false })} />
                        </HStack>
                    </Flex>
                </Stack>

                <Tabs.Root value={tab} onValueChange={(e) => selectTab(e.value)} lazyMount unmountOnExit variant="line">
                    <Tabs.List aria-label={t('partnerPage.tabsAria')} borderColor="border" mb={6}>
                        {([
                            ["overview", t('partnerPage.overviewTab')],
                            ["brands", `${t('partnerPage.brandsTab')} · ${brandCount}`],
                            ["codes", `${t('partnerPage.codesTab')} · ${codeCount}`],
                        ] as const).map(([value, label]) => (
                            <Tabs.Trigger
                                key={value}
                                value={value}
                                textStyle="label"
                                color="muted"
                                _selected={{ color: "primary", "--indicator-color": "{colors.primary}" }}
                            >
                                {label}
                            </Tabs.Trigger>
                        ))}
                    </Tabs.List>
                    <Tabs.Content value="overview" p={0}>
                        <Box as="section" aria-label={t('partnerPage.aboutCard')} bg="surface" border="1px solid" borderColor="border" borderRadius="surface" maxW="3xl">
                            <Text as="h3" textStyle="cardTitle" color="text" px={4} pt={4}>{t('partnerPage.aboutCard')}</Text>
                            <Box px={4} pb={2}>
                                <AboutRow label={t('partnerPage.description')}>
                                    {partner.description || <Text as="span" color="outline">—</Text>}
                                </AboutRow>
                                <AboutRow label={t('partnerPage.site')}>
                                    {partner.website_url ? (
                                        <Link href={partner.website_url} target="_blank" rel="noopener noreferrer" color="primary" wordBreak="break-all">
                                            {partner.website_url}
                                        </Link>
                                    ) : <Text as="span" color="outline">—</Text>}
                                </AboutRow>
                                <AboutRow label={t('partnerPage.slug')}>
                                    <Text as="span" fontFamily="mono" wordBreak="break-all">{partner.slug}</Text>
                                </AboutRow>
                                <AboutRow label={t('partnerPage.logoPlate')}>
                                    <Flex align="center" justify="space-between" gap={2} flexWrap="wrap">
                                        <Text as="span">
                                            {partner.logo_plate === "dark" ? t('logoPreview.plateDark') : t('logoPreview.plateLight')}
                                        </Text>
                                        <Button size="sm" variant="ghost" color="primary" textStyle="label" onClick={() => setPreviewOpen(true)}>
                                            {t('partnerPage.viewLogo')}
                                        </Button>
                                    </Flex>
                                </AboutRow>
                            </Box>
                        </Box>
                    </Tabs.Content>
                    <Tabs.Content value="brands" p={0}>
                        <BrandsGridContent partnerId={partner.id} />
                    </Tabs.Content>
                    <Tabs.Content value="codes" p={0}>
                        <CodesGridContent partnerId={partner.id} />
                    </Tabs.Content>
                </Tabs.Root>
            </Stack>

            <LogoPreviewDialog
                open={previewOpen}
                name={partner.name}
                imageId={partner.logo_image_id}
                plate={partner.logo_plate ?? 'light'}
                onClose={() => setPreviewOpen(false)}
                onPlateChange={handlePlateChange}
            />
            {dialogs}
        </>
    );
}
