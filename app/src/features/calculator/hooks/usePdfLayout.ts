import { useCallback, useState } from 'react';
// Por caminho: o barrel reexporta os builders, o que tiraria o jsPDF do chunk lazy.
import { readPdfLayout, writePdfLayout, type PdfLayout } from '@/lib/pdf/layout';

/**
 * A escolha é do aparelho, não do relatório: gravada assim que é feita, sobrevive a um
 * diálogo fechado sem envio, e é relida ao abrir caso outro diálogo a tenha mudado.
 */
export function usePdfLayout() {
    const [layout, setLayout] = useState<PdfLayout>(readPdfLayout);

    const chooseLayout = useCallback((next: PdfLayout) => {
        setLayout(next);
        writePdfLayout(next);
    }, []);

    const reloadLayout = useCallback(() => setLayout(readPdfLayout()), []);

    return { layout, chooseLayout, reloadLayout };
}
