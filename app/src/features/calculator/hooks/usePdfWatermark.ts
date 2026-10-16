import { useEffect, useState } from 'react';
import { useAuth, SessionExpiredError } from '@/features/auth';
import { getPartnerByID } from '@/features/partners';
import { getImageURL } from '@/features/images';
import { getBrsBrand, type BrsBrand } from '@/features/brs';
import type { WatermarkData, WatermarkFallbacks } from '@/lib/pdf';
import type { LogoPlate } from '@/utils/logoPlate';

export type BrsError = 'unconfigured' | 'logo-failed' | 'session-expired' | null;

export interface ResolvedWatermark {
    watermarkData: WatermarkData;
    watermarkFallbacks: WatermarkFallbacks;
}

// One message per failure mode: the generic copy names only one of the three ways
// BRS resolution can fail.
export function brsErrorMessageKey(
    error: BrsError
): 'calculator.brsUnavailable' | 'calculator.brsLogoUnavailable' | 'common.sessionExpiredToast' {
    if (error === 'logo-failed') return 'calculator.brsLogoUnavailable';
    if (error === 'session-expired') return 'common.sessionExpiredToast';
    return 'calculator.brsUnavailable';
}

// Resolves a report's watermark logos. Shared by every report surface — these are
// compliance rules, not per-screen choices.
export function usePdfWatermark(isBrs: boolean) {
    const { brand, partner } = useAuth();

    const [brsBrand, setBrsBrand] = useState<BrsBrand | null>(null);
    const [brsWatermarkData, setBrsWatermarkData] = useState<WatermarkData | null>(null);
    const [brsError, setBrsError] = useState<BrsError>(null);
    const [isBrsLoading, setIsBrsLoading] = useState(false);

    // Resolved before Generate is clicked, so the disabled state and warning are right
    // from the moment a BRS cultivar is selected.
    useEffect(() => {
        if (!isBrs) {
            setBrsBrand(null);
            setBrsWatermarkData(null);
            setBrsError(null);
            setIsBrsLoading(false);
            return;
        }

        let cancelled = false;
        setIsBrsLoading(true);
        setBrsBrand(null);
        setBrsWatermarkData(null);
        setBrsError(null);

        (async () => {
            try {
                // resolveBrsBrand returns the session brand itself when it holds the
                // licence, so a licensed brand can answer this without the server.
                const resolvedBrand = brand?.can_sell_brs
                    ? {
                        id: brand.id,
                        name: brand.name,
                        partner_logo_image_id: partner?.logo_image_id ?? '',
                        brand_logo_image_id: brand.logo_image_id,
                        brand_logo_plate: brand.logo_plate,
                    }
                    : await getBrsBrand(brand?.id ?? '');
                if (cancelled) return;
                setBrsBrand(resolvedBrand);

                if (!resolvedBrand) {
                    setBrsError('unconfigured');
                    return;
                }

                let partnerBrandLogoUrl = '';
                try {
                    partnerBrandLogoUrl = (await getImageURL(resolvedBrand.brand_logo_image_id)).url;
                } catch (apiError) {
                    console.warn("Unable to retrieve the BRS brand logo:", apiError);
                }

                if (cancelled) return;

                if (!partnerBrandLogoUrl) {
                    setBrsError('logo-failed');
                    return;
                }

                // partnerLogoUrl is filled in at generate time from the
                // session's own partner; only the brand logo is resolved here.
                setBrsWatermarkData({
                    partnerLogoUrl: '',
                    partnerLogoPlate: 'light',
                    partnerBrandLogoUrl,
                    partnerBrandLogoPlate: resolvedBrand.brand_logo_plate ?? 'light',
                });
            } catch (error) {
                if (cancelled) return;
                setBrsBrand(null);
                setBrsWatermarkData(null);
                if (error instanceof SessionExpiredError) {
                    setBrsError('session-expired');
                } else {
                    console.warn("Unable to resolve the BRS brand watermark:", error);
                    setBrsError('unconfigured');
                }
            } finally {
                if (!cancelled) setIsBrsLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [isBrs, brand?.id, brand?.can_sell_brs, brand?.name, brand?.logo_image_id, brand?.logo_plate, partner?.logo_image_id]);

    const brsUnavailable = isBrs && !isBrsLoading && !brsWatermarkData;

    // resolveWatermark returns null only when callers should already have refused,
    // which is what makes the assertion below safe.
    const resolveForGeneration = async (): Promise<ResolvedWatermark> => {
        const { resolveWatermark, BUNDLED_WATERMARK_FALLBACKS, BUNDLED_FALLBACK_LOGO } = await import("@/lib/pdf");

        // The issuing partner is the logged-in user's own on every
        // report, BRS or not — only the brand mark differs.
        let partnerLogoUrl = '';
        let partnerLogoPlate: LogoPlate = 'light';
        let partnerWebsiteUrl: string | undefined;
        if (brand?.partner_id) {
            try {
                // The session's partner is cached for offline use; a request here
                // would fail offline and send the report to the bundled logo.
                const partnerData = partner?.id === brand.partner_id
                    ? partner
                    : await getPartnerByID(brand.partner_id);
                partnerLogoPlate = partnerData?.logo_plate ?? 'light';
                partnerWebsiteUrl = partnerData?.website_url || undefined;
                if (partnerData?.logo_image_id) {
                    partnerLogoUrl = (await getImageURL(partnerData.logo_image_id)).url;
                }
            } catch (apiError) {
                console.warn("Unable to retrieve partner data for the watermark:", apiError);
            }
        }

        let partnerBrandLogoUrl = '';
        if (!isBrs && brand?.logo_image_id) {
            try {
                partnerBrandLogoUrl = (await getImageURL(brand.logo_image_id)).url;
            } catch (apiError) {
                console.warn("Unable to retrieve brand logo for the watermark:", apiError);
            }
        }

        const sessionWatermark: WatermarkData = {
            partnerLogoUrl,
            partnerLogoPlate,
            partnerBrandLogoUrl,
            partnerBrandLogoPlate: brand?.logo_plate ?? 'light',
            partnerWebsiteUrl,
        };

        return {
            watermarkData: resolveWatermark(isBrs, sessionWatermark, brsWatermarkData)!,
            watermarkFallbacks: isBrs
                // No fallback for the licensed logo: an approximate brand mark on a BRS report is
                // the compliance failure this exists to prevent, so generation aborts.
                ? { partnerLogo: BUNDLED_FALLBACK_LOGO, partnerBrandLogo: null }
                : BUNDLED_WATERMARK_FALLBACKS,
        };
    };

    return {
        brsBrand,
        brsWatermarkData,
        brsError,
        isBrsLoading,
        brsUnavailable,
        resolveForGeneration,
    };
}
