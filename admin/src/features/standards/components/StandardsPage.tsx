import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { MdFilterList } from "react-icons/md";
import { usePartners } from "@/features/partners";
import { useLanguage } from "@/i18n";
import { AppSelect, HeaderActionOverlay } from "@/components/ui";
import { usePageHeader } from "@/components/layout";
import { StandardsSection } from "@/features/standards";

export function StandardsPage() {
    usePageHeader('pageTitles.standards');
    const { t } = useLanguage();
    const { partners, allBrands } = usePartners();
    const [searchParams, setSearchParams] = useSearchParams();

    const brandFilter = searchParams.get("brand") ?? "";

    const setBrandFilter = (id: string) => {
        setSearchParams(id ? { brand: id } : {});
    };

    const partnersById = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

    return (
        <StandardsSection
            brandId={brandFilter || undefined}
            filter={(
                <HeaderActionOverlay icon={<MdFilterList />} label={t('standardsPage.brandFilterLabel')} closeLabel={t('common.close')}>
                    <AppSelect
                        w={{ base: "full", md: "auto" }}
                        minW={{ md: "240px" }}
                        label={t('standardsPage.brandFilterLabel')}
                        placeholder={t('standardsPage.allBrandsOption')}
                        emptyOptionLabel={t('standardsPage.allBrandsOption')}
                        value={brandFilter}
                        onValueChange={setBrandFilter}
                        options={allBrands.map((brand) => {
                            const partner = partnersById.get(brand.partner_id);
                            return {
                                value: brand.id,
                                label: partner ? `${brand.name} — ${partner.name}` : brand.name,
                            };
                        })}
                    />
                </HeaderActionOverlay>
            )}
        />
    );
}
