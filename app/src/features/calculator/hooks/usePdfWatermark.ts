import { useEffect, useState } from 'react';
import { useAuth, SessionExpiredError } from '@/features/auth';
import { getPartnerByID } from '@/features/partners';
import { getImageURL } from '@/features/images';
import { getBrsBrand, type BrsBrand } from '@/features/brs';
import type { WatermarkData, WatermarkFallbacks } from '@/lib/pdf';

export type BrsError = 'unconfigured' | 'logo-failed' | 'session-expired' | null;

export interface ResolvedWatermark {
    watermarkData: WatermarkData;
    watermarkFallbacks: WatermarkFallbacks;
}

// `calculator.brsUnavailable` ("no licensed brand configured") only actually
// matches one of the three ways BRS resolution can fail — this maps each to
// its own copy so the message the user sees always names the real cause.
export function brsErrorMessageKey(
    error: BrsError
): 'calculator.brsUnavailable' | 'calculator.brsLogoUnavailable' | 'common.sessionExpiredToast' {
    if (error === 'logo-failed') return 'calculator.brsLogoUnavailable';
    if (error === 'session-expired') return 'common.sessionExpiredToast';
    return 'calculator.brsUnavailable';
}

/**
 * Resolves the logos a generated PDF is watermarked with. Shared by every
 * report surface: the rules are compliance rules, not per-screen choices.
 */
export function usePdfWatermark(isBrs: boolean) {
    const { brand } = useAuth();

    const [brsBrand, setBrsBrand] = useState<BrsBrand | null>(null);
    const [brsWatermarkData, setBrsWatermarkData] = useState<WatermarkData | null>(null);
    const [brsError, setBrsError] = useState<BrsError>(null);
    const [isBrsLoading, setIsBrsLoading] = useState(false);

    // Pre-flight resolution of the licensed BRS brand: this must be known
    // before the user clicks Generate, so the button's disabled state and
    // the warning shown below are correct from the moment a BRS cultivar is
    // selected, not only after a failed generation attempt.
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
                const resolvedBrand = await getBrsBrand(brand?.id ?? '');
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
                setBrsWatermarkData({ partnerLogoUrl: '', partnerBrandLogoUrl });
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
    }, [isBrs, brand?.id]);

    const brsUnavailable = isBrs && !isBrsLoading && !brsWatermarkData;

    // Callers must have refused generation while `brsUnavailable` is true;
    // resolveWatermark only returns null in exactly that combination, which
    // is why the non-null assertion below holds.
    const resolveForGeneration = async (): Promise<ResolvedWatermark> => {
        const { resolveWatermark, BUNDLED_WATERMARK_FALLBACKS } = await import("@/lib/pdf");

        // The issuing partner is the logged-in user's own on every
        // report, BRS or not — only the brand mark differs.
        let partnerLogoUrl = '';
        if (brand?.partner_id) {
            try {
                const partnerData = await getPartnerByID(brand.partner_id);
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

        const sessionWatermark: WatermarkData = { partnerLogoUrl, partnerBrandLogoUrl };

        return {
            watermarkData: resolveWatermark(isBrs, sessionWatermark, brsWatermarkData)!,
            watermarkFallbacks: isBrs
                // The licensed brand logo has no fallback on purpose: an
                // approximate brand mark on a BRS report is the exact
                // compliance failure this feature exists to prevent, so
                // generation aborts instead. The partner logo is the user's
                // own either way, so it degrades to the bundled art like any
                // other report.
                ? { partnerLogo: BUNDLED_WATERMARK_FALLBACKS.partnerLogo, partnerBrandLogo: null }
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
