import { useCallback, useState } from 'react';
// By path: the barrel re-exports the builders, which would pull jsPDF out of its lazy chunk.
import { readPdfLayout, writePdfLayout, type PdfLayout } from '@/lib/pdf/layout';

// The choice is the device's, not the report's: it is written the moment it is made, so a
// dialog dismissed unsent still keeps it, and re-read on open in case another dialog changed it.
export function usePdfLayout() {
    const [layout, setLayout] = useState<PdfLayout>(readPdfLayout);

    const chooseLayout = useCallback((next: PdfLayout) => {
        setLayout(next);
        writePdfLayout(next);
    }, []);

    const reloadLayout = useCallback(() => setLayout(readPdfLayout()), []);

    return { layout, chooseLayout, reloadLayout };
}
