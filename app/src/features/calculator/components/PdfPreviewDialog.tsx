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
    // Callback ref com estado: o Ark porta o conteúdo um commit depois de open mudar, então
    // um efeito dependente de open acha o ref ainda null e nunca roda de novo.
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
                // O build moderno usa Map.getOrInsertComputed e afins nativamente, e WebViews antigos
                // caíam no fallback; o legacy faz polyfill, no worker também.
                const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
                pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
                    'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
                    import.meta.url,
                ).href;

                const doc = await pdfjsLib.getDocument(blobUrl).promise;
                if (cancelled) {
                    // O cleanup já rodou e não achou nada; sem destruir aqui, este proxy vaza.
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

    // Uma rotação muda a largura para a qual as páginas foram rasterizadas, e um canvas não
    // reescala sem redesenhar. Mudanças abaixo de 32px não valem a pena.
    useEffect(() => {
        if (!open || !container || typeof ResizeObserver === 'undefined') return;

        const observer = new ResizeObserver(([entry]) => {
            const width = Math.round(entry.contentRect.width);
            setRenderWidth((previous) => (Math.abs(previous - width) > 32 ? width : previous));
        });
        observer.observe(container);

        return () => observer.disconnect();
    }, [open, container]);

    // Os canvases sempre estão no DOM (mesmo ocultos) para receber o desenho enquanto o status
    // ainda é 'loading', e aparecem quando fica pronto.
    useEffect(() => {
        if (pageCount === 0 || !docRef.current) return;

        let cancelled = false;
        const doc = docRef.current;
        // Uma tarefa de pintura continua após o teardown, e um resize limpa o canvas sob ela:
        // páginas pela metade. Só a própria tarefa pode ser parada.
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
                // Uma tarefa cancelada rejeita; isso é obra deste próprio efeito.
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

    // Tela cheia, não janela: o documento é o motivo desta superfície, e o vendedor entrega o
    // celular ao cliente neste momento.
    return (
        <Dialog.Root
            motionPreset="slide-in-bottom"
            scrollBehavior="inside"
            open={open}
            onOpenChange={(e) => !isBusy && !e.open && onCancel()}
        >
            <Portal>
                <Dialog.Backdrop />
                {/* size="full" perde para o inset e o limite de altura do recipe, então a geometria
                    de ponta a ponta é definida aqui. */}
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
                        {/* Três glifos soltos parecem o chrome de PDF do navegador, então compartilhar
                            leva a palavra; só baixar, o adivinhável, fica como glifo. */}
                        <Dialog.Header
                            // A app bar do M3 só ganha tom quando o conteúdo passa por baixo dela, então só se
                            // separa do documento quando há do que se separar.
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
                            {/* Não é CloseTrigger, que o recipe fixa no canto superior direito, onde
                                este X não pode ficar. Escape e o backdrop também chegam aqui. */}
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

                            {/* O botão de fechar já cancela, então não há outro cancelar embaixo. */}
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

                                {/* Compartilhar é o propósito desta tela: o único controle com tom
                                    e o único que diz o que faz. */}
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
                            // O indicador de início do sistema fica sobre a última página.
                            pb={`calc(var(--chakra-spacing-4) + env(safe-area-inset-bottom))`}
                        >
                            {/* Os canvases preenchem esta caixa, então é o limite que
                                impede uma página A4 de se esticar pelo desktop. */}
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
                                    {/* Sem isto as páginas se encostam invisíveis: duas
                                        folhas brancas seguidas parecem um documento comprido. */}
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
