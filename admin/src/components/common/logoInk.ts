import { useEffect, useState } from "react";
import { analyseInk, type InkAnalysis, type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";

export interface LogoFacts {
    width: number;
    height: number;
    ink: InkAnalysis | null;
}

// Loaded through a second Image rather than the one on screen: the sample needs
// crossOrigin, and a bucket that does not answer with CORS headers would then
// leave the reader with no logo at all instead of no numbers.
export function useLogoFacts(url: string | null): LogoFacts | null {
    // The measured URL is stored with its result so a switch to another logo
    // reads as "not measured yet" without a synchronous reset in the effect.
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
            // A blocked origin costs the numbers, never the preview above them.
            console.warn("[logoArtwork] Could not load the logo for measurement");
        };
        probe.src = url;

        return () => { isMounted = false; };
    }, [url]);

    return measured && measured.url === url ? measured.facts : null;
}

function measureInk(img: HTMLImageElement): InkAnalysis | null {
    try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0);
        return analyseInk(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
    } catch (err) {
        // A canvas tainted by a logo the bucket served without CORS headers throws
        // on read; jsdom has no 2d context at all.
        console.warn("[logoArtwork] Could not measure the logo's ink", err);
        return null;
    }
}

export function usePlateLabels(): Record<LogoPlate, string> {
    const { t } = useLanguage();
    return { light: t('logoPreview.plateLight'), dark: t('logoPreview.plateDark') };
}
