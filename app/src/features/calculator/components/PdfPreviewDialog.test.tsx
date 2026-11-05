import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PdfPreviewDialog } from './PdfPreviewDialog'

const { getDocumentMock } = vi.hoisted(() => ({
    getDocumentMock: vi.fn(),
}))

vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
    GlobalWorkerOptions: { workerSrc: '' },
    getDocument: getDocumentMock,
}))

function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

function makeFakeDoc(numPages: number) {
    return {
        numPages,
        getPage: vi.fn(async () => ({
            getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 150 * scale }),
            render: () => ({ promise: Promise.resolve(), cancel: () => {} }),
        })),
        destroy: vi.fn(async () => {}),
    }
}

const noop = () => {}

// O jsdom não tem ResizeObserver, e o caso que importa é um celular girado dentro do
// visualizador em tela cheia.
class ResizeObserverStub {
    static instances: ResizeObserverStub[] = []
    callback: ResizeObserverCallback
    constructor(callback: ResizeObserverCallback) {
        this.callback = callback
        ResizeObserverStub.instances.push(this)
    }
    observe() {}
    unobserve() {}
    disconnect() {}
    emit(width: number) {
        this.callback([{ contentRect: { width } }] as unknown as ResizeObserverEntry[], this as unknown as ResizeObserver)
    }
}

vi.stubGlobal('ResizeObserver', ResizeObserverStub)

beforeEach(() => {
    ResizeObserverStub.instances = []
})

describe('PdfPreviewDialog', () => {
    it('shows no canvas or error text while the document is loading', async () => {
        const load = deferred<unknown>()
        getDocumentMock.mockReturnValue({ promise: load.promise })

        render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={noop}
                onShare={noop}
                onDownload={noop}
            />
        )

        expect(document.querySelectorAll('canvas')).toHaveLength(0)
        expect(screen.queryByText(/não consegue exibir o pdf aqui/i)).not.toBeInTheDocument()

        // Resolve o carregamento pendente aqui: um loader suspenso sobrevive ao unmount e seu
        // import solto pode perder o mock do próximo teste e carregar o módulo real.
        load.resolve(makeFakeDoc(1))
        await waitFor(() => expect(document.querySelectorAll('canvas')).toHaveLength(1))
    })

    // O worker roda em outro realm, então precisa do build com polyfill tanto quanto a página.
    it('points the worker at the legacy build', async () => {
        getDocumentMock.mockReturnValue({ promise: Promise.resolve(makeFakeDoc(1)) })

        render(<PdfPreviewDialog open blobUrl="blob:fake" onCancel={noop} onShare={noop} onDownload={noop} />)

        await waitFor(() => expect(document.querySelectorAll('canvas')).toHaveLength(1))
        expect(GlobalWorkerOptions.workerSrc).toContain('legacy/build/pdf.worker')
    })

    it('renders one canvas per page once loaded, visible only once ready', async () => {
        const load = deferred<unknown>()
        getDocumentMock.mockReturnValue({ promise: load.promise })

        render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={noop}
                onShare={noop}
                onDownload={noop}
            />
        )

        load.resolve(makeFakeDoc(2))

        // Os canvases montam antes do status ficar pronto, então só toBeVisible, que percorre o
        // wrapper display:none, prova que o estado de carregamento acabou.
        await waitFor(() => {
            const canvases = document.querySelectorAll('canvas')
            expect(canvases).toHaveLength(2)
            canvases.forEach((canvas) => expect(canvas).toBeVisible())
        })
    })

    it('falls back to the unsupported-preview message if getDocument rejects', async () => {
        getDocumentMock.mockReturnValue({ promise: Promise.reject(new Error('boom')) })

        render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={noop}
                onShare={noop}
                onDownload={noop}
            />
        )

        expect(await screen.findByText(/não consegue exibir o pdf aqui/i)).toBeInTheDocument()
    })

    it('falls back to the unsupported-preview message if page rendering rejects', async () => {
        const doc = makeFakeDoc(1)
        doc.getPage = vi.fn(async () => ({
            getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 150 * scale }),
            render: () => ({ promise: Promise.reject(new Error('render failed')), cancel: () => {} }),
        }))
        getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc) })

        render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={noop}
                onShare={noop}
                onDownload={noop}
            />
        )

        expect(await screen.findByText(/não consegue exibir o pdf aqui/i)).toBeInTheDocument()
    })

    it('re-rasterizes the pages when the viewer is resized', async () => {
        const doc = makeFakeDoc(1)
        getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc) })

        render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={noop}
                onShare={noop}
                onDownload={noop}
            />
        )

        await waitFor(() => expect(doc.getPage).toHaveBeenCalledTimes(1))

        const [observer] = ResizeObserverStub.instances
        expect(observer).toBeDefined()
        observer.emit(820)

        await waitFor(() => expect(doc.getPage).toHaveBeenCalledTimes(2))
    })

    it('ignores a resize too small to change how a page rasterizes', async () => {
        const doc = makeFakeDoc(1)
        getDocumentMock.mockReturnValue({ promise: Promise.resolve(doc) })

        render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={noop}
                onShare={noop}
                onDownload={noop}
            />
        )

        await waitFor(() => expect(doc.getPage).toHaveBeenCalledTimes(1))

        // O jsdom informa clientWidth 0, então as páginas foram rasterizadas para 0; 20px de
        // barra de rolagem ou chrome não valem refazer isso.
        ResizeObserverStub.instances[0].emit(20)

        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(doc.getPage).toHaveBeenCalledTimes(1)
    })

    it('calls onCancel when the close button is clicked and nothing is busy', async () => {
        const load = deferred<unknown>()
        getDocumentMock.mockReturnValue({ promise: load.promise })
        const onCancel = vi.fn()

        render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={onCancel}
                onShare={noop}
                onDownload={noop}
            />
        )

        await userEvent.click(screen.getByRole('button', { name: 'Fechar' }))
        expect(onCancel).toHaveBeenCalledOnce()

        // onCancel é só um spy, então o componente segue montado com o loader suspenso;
        // resolva-o antes de o teste acabar.
        load.resolve(makeFakeDoc(1))
        await waitFor(() => expect(document.querySelectorAll('canvas')).toHaveLength(1))
    })
})
