import { useEffect, useState } from 'react';
import { useAuth, SessionExpiredError } from '@/features/auth';
import { getPartnerByID } from '@/features/partners';
import { getLogoDataUrl } from '@/features/images';
import { getBrsBrand, type BrsBrand } from '@/features/brs';
import { BUNDLED_FOOTER_ITEMS, loadFooterItems, type FooterItem } from '@/features/footer';
import type { WatermarkData, WatermarkFallbacks } from '@/lib/pdf';

export type BrsError = 'unconfigured' | 'logo-failed' | 'session-expired' | null;

export interface ResolvedWatermark {
    watermarkData: WatermarkData;
    watermarkFallbacks: WatermarkFallbacks;
    footerItems: FooterItem[];
}

/**
 * Uma mensagem por modo de falha: o texto genérico cita só uma das três formas de a
 * resolução BRS falhar.
 */
export function brsErrorMessageKey(
    error: BrsError
): 'calculator.brsUnavailable' | 'calculator.brsLogoUnavailable' | 'common.sessionExpiredToast' {
    if (error === 'logo-failed') return 'calculator.brsLogoUnavailable';
    if (error === 'session-expired') return 'common.sessionExpiredToast';
    return 'calculator.brsUnavailable';
}

/**
 * Resolve os logos da marca d'água de um relatório. Compartilhado por toda superfície
 * de relatório: são regras de compliance, não escolhas de cada tela.
 */
export function usePdfWatermark(isBrs: boolean) {
    const { brand, partner } = useAuth();

    const [brsBrand, setBrsBrand] = useState<BrsBrand | null>(null);
    const [brsWatermarkData, setBrsWatermarkData] = useState<WatermarkData | null>(null);
    const [brsError, setBrsError] = useState<BrsError>(null);
    const [isBrsLoading, setIsBrsLoading] = useState(isBrs);

    // Resolvido antes do clique em Generate, para o estado desabilitado e o aviso estarem
    // certos desde que um cultivar BRS é selecionado.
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
                // resolveBrsBrand devolve a própria marca da sessão quando ela tem a licença, então
                // uma marca licenciada responde sem o servidor.
                const resolvedBrand = brand?.can_sell_brs
                    ? {
                        id: brand.id,
                        name: brand.name,
                        partner_logo_image_id: partner?.logo_image_id ?? '',
                        brand_logo_image_id: brand.logo_image_id,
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
                    partnerBrandLogoUrl = await getLogoDataUrl(resolvedBrand.brand_logo_image_id, brand?.id ?? '');
                } catch (apiError) {
                    console.warn("Unable to retrieve the BRS brand logo:", apiError);
                }

                if (cancelled) return;

                if (!partnerBrandLogoUrl) {
                    setBrsError('logo-failed');
                    return;
                }

                // partnerLogoUrl é preenchido na geração a partir do parceiro da sessão; aqui só se
                // resolve o logo da marca.
                setBrsWatermarkData({
                    partnerLogoUrl: '',
                    partnerBrandLogoUrl,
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
    }, [isBrs, brand?.id, brand?.can_sell_brs, brand?.name, brand?.logo_image_id, partner?.logo_image_id]);

    const brsUnavailable = isBrs && !isBrsLoading && !brsWatermarkData;

    // resolveWatermark só devolve null quando quem chama já deveria ter recusado, e é
    // isso que torna segura a asserção abaixo.
    const resolveForGeneration = async (): Promise<ResolvedWatermark> => {
        const { resolveWatermark, BUNDLED_WATERMARK_FALLBACKS, BUNDLED_FALLBACK_LOGO } = await import("@/lib/pdf");

        // O parceiro emissor é o do próprio usuário logado em todo relatório, BRS ou não;
        // só a marca muda.
        let partnerLogoUrl = '';
        let partnerWebsiteUrl: string | undefined;
        if (brand?.partner_id) {
            try {
                // O parceiro da sessão fica em cache para uso offline; uma requisição aqui falharia
                // offline e mandaria o relatório para o logo embutido.
                const partnerData = partner?.id === brand.partner_id
                    ? partner
                    : await getPartnerByID(brand.partner_id);
                partnerWebsiteUrl = partnerData?.website_url || undefined;
                if (partnerData?.logo_image_id) {
                    partnerLogoUrl = await getLogoDataUrl(partnerData.logo_image_id, brand.id);
                }
            } catch (apiError) {
                console.warn("Unable to retrieve partner data for the watermark:", apiError);
            }
        }

        let partnerBrandLogoUrl = '';
        if (!isBrs && brand?.logo_image_id) {
            try {
                partnerBrandLogoUrl = await getLogoDataUrl(brand.logo_image_id, brand.id);
            } catch (apiError) {
                console.warn("Unable to retrieve brand logo for the watermark:", apiError);
            }
        }

        const sessionWatermark: WatermarkData = {
            partnerLogoUrl,
            partnerBrandLogoUrl,
            partnerWebsiteUrl,
        };

        const footerItems = brand?.id ? await loadFooterItems(brand.id) : BUNDLED_FOOTER_ITEMS;

        return {
            footerItems,
            watermarkData: resolveWatermark(isBrs, sessionWatermark, brsWatermarkData)!,
            watermarkFallbacks: isBrs
                // Sem fallback para o logo licenciado: uma marca aproximada num relatório BRS é a
                // falha de compliance que isto evita, então a geração aborta.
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
