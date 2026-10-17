import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Link, Stack, Tabs, Text } from "@chakra-ui/react";
import { MdSearchOff } from "react-icons/md";
import { CardActions, EmptyState, ErrorState, LoadingState, LogoPreviewDialog } from "@/components/common";
import { toaster } from "@/components/ui";
// Direct path: the layout barrel re-exports AccountSurface, which reaches pages again.
import { usePageHeader } from "@/components/layout/PageHeaderContext";
import { usePartners } from "@/features/partners/context";
import { useImageURLs } from "@/features/images";
import { type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";
import { BrandsListContent } from "./BrandsList";
import { CodesGridContent } from "./CodesGrid";
import { PartnerLogo, StatusChip } from "./PartnersList";
import { siteLabel } from "./format";
import { AboutCard, AboutRow, LogoButton, Missing, PlateRow, RecordHeader, RecordTabs } from "./recordPage";
import { usePartnerActions } from "./usePartnerActions";
import { useTabParam } from "./useTabParam";

const TABS = ["overview", "brands", "codes"] as const;

export function PartnerPage() {
    usePageHeader('pageTitles.partners');
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { t } = useLanguage();
    const { partners, allBrands, allCodes, isLoading, error, update, refetch } = usePartners();
    const { isActive, openEdit, menuActions, dialogs } = usePartnerActions({
        onDeleted: () => navigate("/partners", { replace: true }),
    });
    const [previewOpen, setPreviewOpen] = useState(false);
    const [tab, selectTab] = useTabParam(TABS);
    const partner = partners.find((p) => p.id === id) ?? null;
    const { urls, isResolving } = useImageURLs([partner?.logo_image_id]);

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
    // Dialogs stay mounted: a failed background sync must not close an edit mid-typing.
    if (error) return <><ErrorState message={t('partners.loadError')} onRetry={refetch} />{dialogs}</>;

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

    return (
        <>
            <Stack gap={6} maxW="6xl" mx="auto" w="full">
                <RecordHeader
                    breadcrumbAria={t('partnerPage.breadcrumbAria')}
                    parentTo="/partners"
                    parentLabel={t('pageTitles.partners')}
                    name={partner.name}
                    logo={(
                        <LogoButton label={t('logoPreview.openAria', { name: partner.name })} onClick={() => setPreviewOpen(true)}>
                            <PartnerLogo partner={partner} url={urls[partner.logo_image_id]} isResolving={isResolving(partner.logo_image_id)} size="lg" />
                        </LogoButton>
                    )}
                    facts={(
                        <>
                            <StatusChip partnerId={partner.id} active={isActive(partner)} />
                            {partner.website_url && (
                                <Link href={partner.website_url} target="_blank" rel="noopener noreferrer" color="primary" textStyle="body"
                                    display="block" minW={0} truncate>
                                    {siteLabel(partner.website_url)}
                                </Link>
                            )}
                        </>
                    )}
                    actions={(
                        <>
                            <Button
                                size="sm" variant="outline" borderColor="outline" color="primary" textStyle="label"
                                onClick={() => openEdit(partner)}
                            >
                                {t('partners.editAria')}
                            </Button>
                            <CardActions actions={menuActions(partner, { withEdit: false })} />
                        </>
                    )}
                />

                <RecordTabs
                    ariaLabel={t('partnerPage.tabsAria')}
                    value={tab}
                    onChange={selectTab}
                    tabs={[
                        ["overview", t('partnerPage.overviewTab')],
                        ["brands", `${t('partnerPage.brandsTab')} · ${brandCount}`],
                        ["codes", `${t('partnerPage.codesTab')} · ${codeCount}`],
                    ]}
                >
                    <Tabs.Content value="overview" p={0}>
                        <AboutCard title={t('partnerPage.aboutCard')}>
                            <AboutRow label={t('partnerPage.description')}>
                                {partner.description || <Missing />}
                            </AboutRow>
                            <AboutRow label={t('partnerPage.site')}>
                                {partner.website_url ? (
                                    <Link href={partner.website_url} target="_blank" rel="noopener noreferrer" color="primary" wordBreak="break-all">
                                        {partner.website_url}
                                    </Link>
                                ) : <Missing />}
                            </AboutRow>
                            <AboutRow label={t('partnerPage.slug')}>
                                <Text as="span" fontFamily="mono" wordBreak="break-all">{partner.slug}</Text>
                            </AboutRow>
                            <PlateRow plate={partner.logo_plate} onView={() => setPreviewOpen(true)} />
                        </AboutCard>
                    </Tabs.Content>
                    <Tabs.Content value="brands" p={0}>
                        <BrandsListContent partnerId={partner.id} />
                    </Tabs.Content>
                    <Tabs.Content value="codes" p={0}>
                        <CodesGridContent partnerId={partner.id} />
                    </Tabs.Content>
                </RecordTabs>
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
