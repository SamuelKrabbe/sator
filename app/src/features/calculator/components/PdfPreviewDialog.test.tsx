import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { PdfPreviewDialog } from './PdfPreviewDialog'

const { getDocumentMock } = vi.hoisted(() => ({
    getDocumentMock: vi.fn(),
}))

vi.mock('pdfjs-dist', () => ({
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

// jsdom ships no ResizeObserver, and the dialog now re-rasterizes its pages
// when the container width changes — a phone rotated inside the full-screen
// viewer is the case that matters.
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

        // Settle the pending load before this test ends. RTL's automatic
        // afterEach unmount runs the effect's cleanup (cancelled = true), but
        // if `load.promise` is left forever-pending, the component's async
        // loader IIFE stays suspended on it and keeps existing past unmount
        // instead of running to completion. Per the instrumented trace in
        // task-2-debug-findings.md, that leftover suspended invocation
        // coincides with the *next* test's own `await import('pdfjs-dist')`
        // occasionally missing the vi.mock interception and loading the real
        // module (which throws under jsdom). Resolving here and waiting for
        // the resulting canvas forces both of this component's effects to
        // run to completion while this test is still in control, so nothing
        // is left running across the test boundary.
        load.resolve(makeFakeDoc(1))
        await waitFor(() => expect(document.querySelectorAll('canvas')).toHaveLength(1))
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

        // Canvases are mounted (but kept hidden behind a display:none
        // wrapper) as soon as pageCount is known, before status ever reaches
        // 'ready' — so asserting length alone doesn't prove the component
        // ever left the loading state. toBeVisible() also walks ancestor
        // styles, so it fails for as long as the wrapper stays display:none,
        // which is only lifted by the ready-state setStatus('ready') call.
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

        // jsdom reports clientWidth 0, so the pages were rasterized for 0 —
        // 20px of scrollbar or chrome is not worth redoing that.
        ResizeObserverStub.instances[0].emit(20)

        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(doc.getPage).toHaveBeenCalledTimes(1)
    })

    it('calls onCancel when the cancel button is clicked and nothing is busy', async () => {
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

        await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
        expect(onCancel).toHaveBeenCalledOnce()

        // Same reason as the first test above: onCancel here is just a spy
        // (it doesn't flip the `open` prop), so the component is still
        // mounted and its loader effect still suspended on `load.promise`.
        // Leaving it forever-pending would strand that effect past this
        // test's end and risk the same leaked-import race the isolation fix
        // above addresses. Settle it and wait for a stable end state first.
        load.resolve(makeFakeDoc(1))
        await waitFor(() => expect(document.querySelectorAll('canvas')).toHaveLength(1))
    })
})
