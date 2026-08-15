import { Box, Button, CloseButton, Dialog, HStack, Portal, Text } from '@chakra-ui/react';
import { LoadingState } from '@/components/common';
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
    const [renderWidth, setRenderWidth] = useState(0);
    const docRef = useRef<PDFDocumentProxy | null>(null);
    const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
    // A state-backed callback ref, not useRef: Ark portals the dialog's
    // content a commit after `open` flips, so an effect keyed on `open` finds
    // containerRef.current still null and never runs again. Nothing measured
    // the container, and resizing did nothing at all.
    const [container, setContainer] = useState<HTMLDivElement | null>(null);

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

    // The viewer fills the screen, so a rotated phone changes the width the
    // pages were rasterized for. A canvas cannot be re-scaled without being
    // redrawn, hence the re-render; sub-32px changes (scrollbar, chrome) are
    // not worth the work.
    useEffect(() => {
        if (!open || !container || typeof ResizeObserver === 'undefined') return;

        const observer = new ResizeObserver(([entry]) => {
            const width = Math.round(entry.contentRect.width);
            setRenderWidth((previous) => (Math.abs(previous - width) > 32 ? width : previous));
        });
        observer.observe(container);

        return () => observer.disconnect();
    }, [open, container]);

    // Canvases are always rendered to the DOM (even if hidden) so they can be
    // rendered to while status is still 'loading', then shown when ready.
    useEffect(() => {
        if (pageCount === 0 || !docRef.current) return;

        let cancelled = false;
        const doc = docRef.current;
        // A render already painting keeps painting after its effect is torn
        // down: setting `cancelled` only stops the *loop*. A re-render then
        // resizes the same canvas underneath it — which clears it — and the
        // two tasks interleave, leaving pages half-painted. Only the task
        // itself can be stopped.
        let activeRender: { cancel: () => void } | null = null;

        (async () => {
            try {
                const containerWidth = renderWidth || container?.clientWidth || 0;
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

                    const task = page.render({ canvas, viewport });
                    activeRender = task;
                    await task.promise;
                    activeRender = null;
                }

                if (!cancelled) setStatus('ready');
            } catch (error) {
                // A cancelled task rejects; that is this effect's own doing.
                if (cancelled) return;
                console.error(error);
                setStatus('error');
            }
        })();

        return () => {
            cancelled = true;
            activeRender?.cancel();
        };
    }, [pageCount, renderWidth, container]);

    // Full screen, not a window: the document is the whole point of this
    // surface, and a salesperson hands the phone over at this moment.
    return (
        <Dialog.Root
            motionPreset="slide-in-bottom"
            scrollBehavior="inside"
            open={open}
            onOpenChange={(e) => !isBusy && !e.open && onCancel()}
        >
            <Portal>
                <Dialog.Backdrop />
                {/* The app's dialog recipe insets every dialog (10vh top, 4 side)
                    and caps its height; size="full" loses to that base, so the
                    full-bleed geometry is set here instead. */}
                <Dialog.Positioner p={0} alignItems="stretch">
                    <Dialog.Content
                        bg="surfaceContainer.low"
                        display="flex"
                        flexDirection="column"
                        w="100vw"
                        maxW="100vw"
                        h="100dvh"
                        maxH="100dvh"
                        m={0}
                        borderRadius="0"
                    >
                        <Dialog.Header
                            bg="surface"
                            borderBottomWidth="1px"
                            borderColor="border"
                            py={3}
                        >
                            <Dialog.Title textStyle="cardTitle">
                                {t('calculator.pdfPreviewTitle')}
                            </Dialog.Title>
                        </Dialog.Header>

                        {/* Bare, the trigger renders an empty square: Chakra 3's
                            CloseTrigger carries no icon of its own. */}
                        <Dialog.CloseTrigger asChild>
                            <CloseButton
                                size="sm"
                                variant="ghost"
                                disabled={isBusy}
                                aria-label={t('common.close')}
                            />
                        </Dialog.CloseTrigger>

                        <Dialog.Body p={0} flex="1">
                            {/* The canvases fill this box, so the cap is what
                                stops an A4 page from stretching across a desktop. */}
                            <Box ref={setContainer} w="full" maxW="820px" mx="auto" px={{ base: 0, md: 4 }} py={{ base: 0, md: 4 }}>
                                {status === 'loading' && (
                                    <Box minH="70dvh" p={4}>
                                        <LoadingState rows={8} rowHeight="8%" />
                                    </Box>
                                )}

                                {status === 'error' && (
                                    <Text color="muted" p={4} textAlign="center">
                                        {t('calculator.pdfPreviewUnsupported')}
                                    </Text>
                                )}

                                <div style={{ display: status === 'ready' ? 'block' : 'none' }}>
                                    {/* Pages abut invisibly without this — two white
                                        sheets in a row read as one long document. */}
                                    {Array.from({ length: pageCount }).map((_, index) => (
                                        <Box key={index} mb={{ base: 2, md: 4 }} boxShadow="sm">
                                            <canvas
                                                ref={(el) => { canvasRefs.current[index] = el; }}
                                                style={{ display: 'block', margin: '0 auto' }}
                                            />
                                        </Box>
                                    ))}
                                </div>
                            </Box>
                        </Dialog.Body>

                        <Dialog.Footer
                            bg="surface"
                            borderTopWidth="1px"
                            borderColor="border"
                            gap={3}
                            justifyContent="stretch"
                            flexDirection={{ base: 'column-reverse', sm: 'row' }}
                            // The home indicator sits over a full-bleed footer.
                            pb={`calc(var(--chakra-spacing-4) + env(safe-area-inset-bottom))`}
                        >
                            <Button
                                variant="ghost"
                                color="danger"
                                onClick={onCancel}
                                disabled={isBusy}
                                w={{ base: 'full', sm: 'auto' }}
                            >
                                {t('common.cancel')}
                            </Button>

                            <HStack gap={3} flex="1" justify="flex-end" w={{ base: 'full', sm: 'auto' }}>
                                <Button
                                    variant="outline"
                                    onClick={onDownload}
                                    loading={isDownloading}
                                    disabled={isSharing}
                                    flex={{ base: '1', sm: 'initial' }}
                                >
                                    {t('calculator.pdfPreviewDownload')}
                                </Button>

                                {/* Sharing is what this screen exists for — it is
                                    the only solid button on it. */}
                                <Button
                                    bg={{ _light: 'pasture.600', _dark: 'pasture.400' }}
                                    color={{ _light: 'white', _dark: 'gray.900' }}
                                    fontWeight="semibold"
                                    _hover={{ bg: { _light: 'pasture.700', _dark: 'pasture.300' } }}
                                    _active={{ bg: { _light: 'pasture.800', _dark: 'pasture.500' } }}
                                    onClick={onShare}
                                    loading={isSharing}
                                    disabled={isDownloading}
                                    flex={{ base: '1', sm: 'initial' }}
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
