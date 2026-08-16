import { Box, Button, CloseButton, Dialog, HStack, IconButton, Portal, Text } from '@chakra-ui/react';
import { MdIosShare, MdOutlineFileDownload } from 'react-icons/md';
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
    const [isScrolled, setIsScrolled] = useState(false);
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
            setIsScrolled(false);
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
                        {/* Three unlabelled glyphs on an empty band read as a
                            browser's own PDF chrome, not as this app's. The
                            title says what the surface is and the share action
                            carries its word, so only the download stays a bare
                            glyph — the one action a reader can guess. */}
                        <Dialog.Header
                            // M3's top app bar is flat over an unscrolled page
                            // and tints itself once content passes under it, so
                            // the bar separates from the document only when
                            // there is something to separate from.
                            bg={isScrolled ? 'surfaceContainer' : 'transparent'}
                            borderBottomWidth={isScrolled ? '1px' : '0'}
                            borderColor="border"
                            transition="background-color var(--chakra-durations-quick) var(--chakra-easings-m3Standard)"
                            display="flex"
                            alignItems="center"
                            gap={2}
                            minH="64px"
                            px={4}
                            py={3}
                            pt={`calc(var(--chakra-spacing-3) + env(safe-area-inset-top))`}
                        >
                            {/* A plain button, not Dialog.CloseTrigger: the
                                recipe positions that slot absolutely at the top
                                right, which is the one place this X must not be.
                                onOpenChange already routes Escape and the
                                backdrop to the same handler. */}
                            <CloseButton
                                size="md"
                                variant="ghost"
                                flexShrink={0}
                                disabled={isBusy}
                                onClick={onCancel}
                                aria-label={t('common.close')}
                            />

                            <Dialog.Title flex="1" minW={0}>
                                <Text textStyle="label" color="text" truncate>
                                    {t('calculator.pdfPreviewTitle')}
                                </Text>
                                {pageCount > 1 && (
                                    <Text textStyle="bodySm" color="muted" truncate>
                                        {t('calculator.pdfPreviewPages', { count: pageCount })}
                                    </Text>
                                )}
                            </Dialog.Title>

                            {/* Close on the left, actions on the right — the
                                close button already cancels, so there is no
                                second cancel at the bottom. */}
                            <HStack gap={1} flexShrink={0}>
                                <IconButton
                                    variant="ghost"
                                    color="muted"
                                    onClick={onDownload}
                                    loading={isDownloading}
                                    disabled={isSharing}
                                    aria-label={t('calculator.pdfPreviewDownload')}
                                >
                                    <MdOutlineFileDownload />
                                </IconButton>

                                {/* Sharing is what this screen exists for — it is
                                    the only tinted control on it, and the only
                                    one that spells out what it does. */}
                                <Button
                                    size="sm"
                                    bg="primary"
                                    color="onPrimary"
                                    borderRadius="control"
                                    _hover={{ bg: 'primaryHover' }}
                                    onClick={onShare}
                                    loading={isSharing}
                                    disabled={isDownloading}
                                >
                                    <MdIosShare />
                                    {t('calculator.pdfPreviewShare')}
                                </Button>
                            </HStack>
                        </Dialog.Header>

                        <Dialog.Body
                            p={0}
                            flex="1"
                            onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 0)}
                            // The home indicator sits over the last page.
                            pb={`calc(var(--chakra-spacing-4) + env(safe-area-inset-bottom))`}
                        >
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
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
