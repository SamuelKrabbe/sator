import { useEffect, useState } from "react";
import { analyseInk, sampleDimensions, SAMPLE_MAX_DIM, type InkAnalysis, type LogoPlate } from "@/utils/logoPlate";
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
        // Bounded before the pixels are ever read: the upload dialogs measure the
        // raw file the user picked, and getImageData over a 5000x5000 one hands
        // back 100MB and blocks the main thread for seconds.
        const { width, height } = sampleDimensions(img.naturalWidth, img.naturalHeight, SAMPLE_MAX_DIM);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        // Averaged, not point-sampled: nearest-neighbour drops a wordmark under
        // ~3 rows in a 5000px file outright, and losing a population flips the
        // recommendation to the invisible-wordmark answer this panel exists to
        // prevent. Averaging is premultiplied, so ink over a transparent
        // background comes back as its own colour rather than a blend.
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, width, height);
        return analyseInk(ctx.getImageData(0, 0, width, height).data);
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
