import { Button, Dialog, Flex, HStack, Portal, Spinner, Text } from '@chakra-ui/react';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '@/i18n';
import type { PDFDocumentProxy } from 'pdfjs-dist';

type PreviewStatus = 'idle' | 'loading' | 'ready' | 'error';

interface PdfPreviewDialogProps {
    open: boolean;
    blobUrl: string | null;
    isSharing?: boolean;
    isDownloading?: boolean;
    onCancel: () => void;
    onShare: () => void;
    onDownload: () => void;
}

export function PdfPreviewDialog({
    open,
    blobUrl,
    isSharing = false,
    isDownloading = false,
    onCancel,
    onShare,
    onDownload,
}: PdfPreviewDialogProps) {
    const { t } = useLanguage();
    const isBusy = isSharing || isDownloading;

    const [status, setStatus] = useState<PreviewStatus>('idle');
    const [pageCount, setPageCount] = useState(0);
    const docRef = useRef<PDFDocumentProxy | null>(null);
    const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
    const containerRef = useRef<HTMLDivElement>(null);

    // Load the document whenever the dialog opens with a new blobUrl.
    useEffect(() => {
        if (!open || !blobUrl) {
            docRef.current?.destroy();
            docRef.current = null;
            setStatus('idle');
            setPageCount(0);
            return;
        }

        let cancelled = false;
        setStatus('loading');

        (async () => {
            try {
                const pdfjsLib = await import('pdfjs-dist');
                pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
                    'pdfjs-dist/build/pdf.worker.min.mjs',
                    import.meta.url,
                ).href;

                const doc = await pdfjsLib.getDocument(blobUrl).promise;
                if (cancelled) {
                    // The dialog closed or blobUrl changed while this doc was
                    // in flight. The cleanup below already ran (and found
                    // docRef.current still null), so nothing else will ever
                    // destroy this proxy unless we do it here.
                    doc.destroy();
                    return;
                }

                docRef.current = doc;
                canvasRefs.current = new Array(doc.numPages).fill(null);
                setPageCount(doc.numPages);
            } catch (error) {
                console.error(error);
                if (!cancelled) setStatus('error');
            }
        })();

        return () => {
            cancelled = true;
            docRef.current?.destroy();
            docRef.current = null;
        };
    }, [open, blobUrl]);

    // Render each page's canvas once the document and page count are known.
    // containerRef is always mounted while the dialog is open (see JSX below),
    // so its width is measurable here even before any page has rendered.
    // Canvases are always rendered to the DOM (even if hidden) so they can be
    // rendered to while status is still 'loading', then shown when ready.
    useEffect(() => {
        if (pageCount === 0 || !docRef.current) return;

        let cancelled = false;
        const doc = docRef.current;

        (async () => {
            try {
                const containerWidth = containerRef.current?.clientWidth || 0;
                const dpr = window.devicePixelRatio || 1;

                for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
                    if (cancelled) return;

                    const canvas = canvasRefs.current[pageNumber - 1];
                    if (!canvas) continue;

                    const page = await doc.getPage(pageNumber);
                    const baseViewport = page.getViewport({ scale: 1 });
                    const scale = containerWidth > 0
                        ? (containerWidth / baseViewport.width) * dpr
                        : dpr;
                    const viewport = page.getViewport({ scale });

                    canvas.width = Math.round(viewport.width);
                    canvas.height = Math.round(viewport.height);
                    canvas.style.width = `${viewport.width / dpr}px`;
                    canvas.style.height = `${viewport.height / dpr}px`;

                    await page.render({ canvas, viewport }).promise;
                }

                if (!cancelled) setStatus('ready');
            } catch (error) {
                console.error(error);
                if (!cancelled) setStatus('error');
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [pageCount]);

    return (
        <Dialog.Root
            placement="center"
            scrollBehavior="inside"
            open={open}
            onOpenChange={(e) => !isBusy && !e.open && onCancel()}
        >
            <Portal>
                <Dialog.Backdrop />
                <Dialog.Positioner>
                    {/*
                      The dialog positioner carries a 10vh/20vh top padding
                      (see theme.ts), so a 90dvh content box ends up ~110vh
                      tall overall and pushes the footer below the fold. The
                      canvas body is tall enough to hit that cap every time,
                      unlike the old fixed-height iframe, so cap it lower.
                    */}
                    <Dialog.Content maxH={{ base: "80dvh", sm: "76dvh" }} maxW="90vw">
                        <Dialog.Header>
                            <Dialog.Title>{t('calculator.pdfPreviewTitle')}</Dialog.Title>
                        </Dialog.Header>

                        <Dialog.CloseTrigger disabled={isBusy} />

                        <Dialog.Body p={0}>
                            <div ref={containerRef} style={{ width: '100%' }}>
                                {status === 'loading' && (
                                    <Flex align="center" justify="center" minH="70dvh">
                                        <Spinner size="lg" />
                                    </Flex>
                                )}

                                {status === 'error' && (
                                    <Text color="muted" p={4} textAlign="center">
                                        {t('calculator.pdfPreviewUnsupported')}
                                    </Text>
                                )}

                                <div style={{ display: status === 'ready' ? 'block' : 'none' }}>
                                    {Array.from({ length: pageCount }).map((_, index) => (
                                        <canvas
                                            key={index}
                                            ref={(el) => { canvasRefs.current[index] = el; }}
                                            style={{ display: 'block', margin: '0 auto' }}
                                        />
                                    ))}
                                </div>
                            </div>
                        </Dialog.Body>

                        <Dialog.Footer gap={2} justifyContent="space-between">
                            <Button
                                variant="ghost"
                                color="danger"
                                onClick={onCancel}
                                disabled={isBusy}
                            >
                                {t('common.cancel')}
                            </Button>

                            <HStack gap={2}>
                                <Button
                                    variant="ghost"
                                    color="primary"
                                    onClick={onDownload}
                                    loading={isDownloading}
                                    disabled={isSharing}
                                >
                                    {t('calculator.pdfPreviewDownload')}
                                </Button>

                                <Button
                                    variant="ghost"
                                    color="primary"
                                    onClick={onShare}
                                    loading={isSharing}
                                    disabled={isDownloading}
                                >
                                    {t('calculator.pdfPreviewShare')}
                                </Button>
                            </HStack>
                        </Dialog.Footer>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
