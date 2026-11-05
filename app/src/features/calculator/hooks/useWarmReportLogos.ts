import { useEffect } from 'react';
import { useAuth } from '@/features/auth';
import { getLogoDataUrl } from '@/features/images';
import { getBrsBrand } from '@/features/brs';

/**
 * Logo após o login, quando o vendedor mais provavelmente está online: o primeiro relatório
 * costuma vir depois, num campo sem sinal, e um logo BRS ausente o recusa.
 */
export function useWarmReportLogos() {
    const { brand, partner } = useAuth();
    const brandId = brand?.id;
    const brandLogoId = brand?.logo_image_id;
    const canSellBrs = brand?.can_sell_brs;
    const partnerLogoId = partner?.logo_image_id;

    useEffect(() => {
        if (!brandId) return;
        let cancelled = false;
        const warm = (imageId: string | null | undefined) => {
            if (!imageId) return;
            getLogoDataUrl(imageId, brandId).catch((err) => {
                console.warn("Unable to warm the logo cache:", err);
            });
        };

        warm(partnerLogoId);
        warm(brandLogoId);
        if (!canSellBrs) {
            getBrsBrand(brandId)
                .then((brs) => { if (!cancelled) warm(brs?.brand_logo_image_id); })
                .catch((err) => { console.warn("Unable to warm the BRS logo:", err); });
        }
        return () => { cancelled = true; };
    }, [brandId, brandLogoId, canSellBrs, partnerLogoId]);
}
