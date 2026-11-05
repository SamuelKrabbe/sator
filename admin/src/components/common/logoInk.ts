import { useEffect, useState } from "react";
import { analyseInk, sampleDimensions, SAMPLE_MAX_DIM, type InkAnalysis, type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

export interface LogoFacts {
    width: number;
    height: number;
    ink: InkAnalysis | null;
}

/** Um segundo Image, não o da tela: a amostra precisa de crossOrigin, e um bucket sem CORS
    custaria ao leitor o logo em vez de só os números. */
export function useLogoFacts(url: string | null): LogoFacts | null {
    // A URL medida fica junto do resultado para a troca de logo ler como "ainda não medido" sem
    // um reset síncrono no effect.
    const [measured, setMeasured] = useState<{ url: string; facts: LogoFacts } | null>(null);

    useEffect(() => {
        if (!url) return;

        let isMounted = true;
        const probe = new window.Image();
        probe.crossOrigin = "anonymous";

        probe.onload = () => {
            if (!isMounted) return;
            setMeasured({
                url,
                facts: { width: probe.naturalWidth, height: probe.naturalHeight, ink: measureInk(probe) },
            });
        };
        probe.onerror = () => {
            // Uma origem bloqueada custa os números, nunca a prévia acima deles.
            console.warn("[logoArtwork] Could not load the logo for measurement");
        };
        probe.src = url;

        return () => { isMounted = false; };
    }, [url]);

    return measured && measured.url === url ? measured.facts : null;
}

function measureInk(img: HTMLImageElement): InkAnalysis | null {
    try {
        // Limitado antes de ler pixels: os diálogos medem o arquivo cru, e getImageData em 5000x5000
        // devolve 100MB e bloqueia a thread principal por segundos.
        const { width, height } = sampleDimensions(img.naturalWidth, img.naturalHeight, SAMPLE_MAX_DIM);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        // Média: amostragem pontual perde um wordmark fino e inverte a placa recomendada. É
        // pré-multiplicada, então tinta sobre transparência mantém a própria cor, sem mistura.
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, width, height);
        return analyseInk(ctx.getImageData(0, 0, width, height).data);
    } catch (err) {
        // Um canvas contaminado por logo servido sem headers de CORS lança na leitura; o jsdom não
        // tem contexto 2d.
        console.warn("[logoArtwork] Could not measure the logo's ink", err);
        return null;
    }
}

export function usePlateLabels(): Record<LogoPlate, string> {
    const { t } = useLanguage();
    return { light: t('logoPreview.plateLight'), dark: t('logoPreview.plateDark') };
}
