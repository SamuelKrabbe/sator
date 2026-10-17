import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import { Box, Button, Link, Stack, Tabs, Text } from "@chakra-ui/react";
import { MdSearchOff } from "react-icons/md";
import { CardActions, EmptyState, ErrorState, LoadingState } from "@/components/common";
// Direct path: the layout barrel re-exports AccountSurface, which reaches pages again.
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { usePartners } from "@/features/partners/context";
import { useImageURLs } from "@/features/images";
import { StandardsSection } from "@/features/standards";
import { useLanguage } from "@/i18n";
import { BrandLogo, BrsChips } from "./BrandsList";
import { CodesGridContent } from "./CodesGrid";
import { AboutCard, AboutRow, LogoButton, Missing, PlateRow, RecordHeader, RecordTabs } from "./recordPage";
import { useBrandActions } from "./useBrandActions";
import { useTabParam } from "./useTabParam";

const TABS = ["overview", "standards", "codes"] as const;

export function BrandPage() {
    usePageHeader('pageTitles.brands');
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { t } = useLanguage();
    const { partners, allBrands, allCodes, isBrandsLoading, error, refetch, refetchBrands } = usePartners();
    const brand = allBrands.find((b) => b.id === id) ?? null;
    const { openEdit, openPreview, menuActions, dialogs } = useBrandActions({
        defaultPartnerId: brand?.partner_id,
        onDeleted: () => navigate("/brands", { replace: true }),
    });
    const [tab, selectTab] = useTabParam(TABS);
    const { urls, isResolving } = useImageURLs([brand?.logo_image_id]);

    if (isBrandsLoading) return <LoadingState rows={4} columns={["136px", "1fr"]} />;
    // Dialogs stay mounted: a failed background sync must not close an edit mid-typing.
    // Retry both: `error` is shared, and only a partners sync clears a partners failure.
    if (error) {
        return (
            <>
                <ErrorState message={t('brands.loadError')} onRetry={() => { refetch(); refetchBrands(); }} />
                {dialogs}
            </>
        );
    }

    if (!brand) {
        return (
            <EmptyState
                icon={MdSearchOff}
                title={t('brandPage.notFoundTitle')}
                description={t('brandPage.notFoundBody')}
                action={{ label: t('brandPage.backToList'), onClick: () => navigate("/brands") }}
            />
        );
    }

    const owner = partners.find((p) => p.id === brand.partner_id);
    // Every seller's codes, resellers' included: the tab is everyone selling this brand.
    const codeCount = allCodes.filter((c) => c.brand_id === brand.id).length;
    const ownerLink = owner && (
        <Link asChild color="primary">
            <RouterLink to={`/partners/${owner.id}`}>{owner.name}</RouterLink>
        </Link>
    );

    return (
        <>
            <Stack gap={6} maxW="6xl" mx="auto" w="full">
                <RecordHeader
                    breadcrumbAria={t('brandPage.breadcrumbAria')}
                    parentTo="/brands"
                    parentLabel={t('pageTitles.brands')}
                    name={brand.name}
                    logo={(
                        <LogoButton label={t('logoPreview.openAria', { name: brand.name })} onClick={() => openPreview(brand)}>
                            <BrandLogo brand={brand} url={urls[brand.logo_image_id]} isResolving={isResolving(brand.logo_image_id)} size="lg" />
                        </LogoButton>
                    )}
                    facts={(
                        <>
                            <BrsChips brand={brand} />
                            {ownerLink && <Text as="span" textStyle="body" minW={0} truncate>{ownerLink}</Text>}
                        </>
                    )}
                    actions={(
                        <>
                            <Button
                                size="sm" variant="outline" borderColor="outline" color="primary" textStyle="label"
                                onClick={() => openEdit(brand)}
                            >
                                {t('partnersBrandsDialog.editAria')}
                            </Button>
                            <CardActions actions={menuActions(brand, { withEdit: false })} />
                        </>
                    )}
                />

                <RecordTabs
                    ariaLabel={t('brandPage.tabsAria')}
                    value={tab}
                    onChange={selectTab}
                    tabs={[
                        ["overview", t('brandPage.overviewTab')],
                        ["standards", t('brandPage.standardsTab')],
                        ["codes", `${t('brandPage.codesTab')} · ${codeCount}`],
                    ]}
                >
                    <Tabs.Content value="overview" p={0}>
                        <AboutCard title={t('partnerPage.aboutCard')}>
                            <AboutRow label={t('brandPage.owner')}>{ownerLink || <Missing />}</AboutRow>
                            <AboutRow label={t('brandPage.sellsBrs')}>
                                {brand.can_sell_brs ? t('brandPage.yes') : t('brandPage.no')}
                            </AboutRow>
                            <AboutRow label={t('brandPage.defaultBrs')}>
                                {brand.is_default_brs_brand ? t('brandPage.yes') : t('brandPage.no')}
                            </AboutRow>
                            <PlateRow plate={brand.logo_plate} onView={() => openPreview(brand)} />
                        </AboutCard>
                    </Tabs.Content>
                    <Tabs.Content value="standards" p={0}>
                        <Box bg="surface" border="1px solid" borderColor="border" borderRadius="surface" p={{ base: 4, md: 6 }}>
                            <StandardsSection brandId={brand.id} />
                        </Box>
                    </Tabs.Content>
                    <Tabs.Content value="codes" p={0}>
                        <CodesGridContent brandId={brand.id} />
                    </Tabs.Content>
                </RecordTabs>
            </Stack>
            {dialogs}
        </>
    );
}
