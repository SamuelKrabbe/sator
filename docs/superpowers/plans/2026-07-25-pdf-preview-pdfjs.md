# PDF Preview: pdf.js Canvas Rendering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `<iframe src={blobUrl}>` PDF preview in `app/src/features/calculator/components/PdfPreviewDialog.tsx` with `pdfjs-dist` canvas rendering, so the preview works inline for every platform/browser — including standalone-PWA Chrome on Android, which has no embedded PDF viewer.

**Architecture:** One rendering path for all platforms (no more `navigator.pdfViewerEnabled` branching). On dialog open, lazy-load `pdfjs-dist`, load the document from the existing `blobUrl` prop, and render every page to its own `<canvas>`, stacked vertically inside the dialog's existing scrollable body. `pdfjs-dist` and its worker are bundled as their own lazy-loaded chunks (same pattern as the existing jsPDF/autotable/pako split in `app/vite.config.ts`), excluded from service-worker precache.

**Tech Stack:** `pdfjs-dist@^5.7.284` (Vite 7, React 19, Chakra UI 3, vitest/jsdom).

**Spec:** `docs/superpowers/specs/2026-07-25-pdf-preview-pdfjs-design.md`

## Global Constraints

- Pin `pdfjs-dist` to the `5.x` line (`^5.7.284`), never `6.x` — `6.x` requires Node `>=22.13.0`, but `app-ci.yml` and local dev both pin Node 20. `5.x` requires only Node `>=20`. Do not touch `.github/workflows/app-ci.yml`.
- `pdfjs-dist` (core) and its worker must load as separate chunks, never in the main bundle: `manualChunks` entry in `app/vite.config.ts` + matching `workbox.globIgnores` pattern(s), mirroring the existing `pdf-core`/`pdf-autotable`/`pdf-pako` entries.
- One rendering path everywhere — no `navigator.pdfViewerEnabled` checks, no platform branching. Remove the existing check and its "unsupported browser" fallback text usage as a *platform-detection* path; the same `calculator.pdfPreviewUnsupported` i18n string is reused, but only as an *error-path* fallback (pdf.js failed to load/render).
- All pages stacked vertically in one scrollable body, one `<canvas>` per page. No pagination UI, no zoom/pan controls.
- DPR-aware render scale computed once at dialog open. No recalculation on resize/orientation change.
- No jsdom/vitest coverage of actual canvas pixel rendering (project precedent: `SPVCalculator.test.tsx`'s comment on jsPDF/canvas not being assertable under jsdom; the `canvas` npm package isn't installed). Tests must mock `pdfjs-dist` and assert on the component's state machine (canvas element count, error-text visibility, button wiring) instead.
- `app/` only. Do not touch `admin/` (no PDF preview there) or `app/src/lib/pdf/pdf.ts` (PDF *construction* — out of scope, this plan only changes how the already-built PDF is *previewed*).

---

## File Structure

- Modify: `app/package.json`, `app/package-lock.json` — add `pdfjs-dist` dependency.
- Modify: `app/vite.config.ts` — add `pdf-viewer` chunk + `globIgnores` entries.
- Modify: `app/src/features/calculator/components/PdfPreviewDialog.tsx` — replace iframe with canvas rendering, drop `navigator.pdfViewerEnabled` branch.
- Create: `app/src/features/calculator/components/PdfPreviewDialog.test.tsx` — new test file (none existed before), mocks `pdfjs-dist`.

No other files change. `GeneratePDFDialog.tsx` keeps passing `blobUrl` exactly as it does today (`URL.createObjectURL(built.doc.output('blob'))`) — `pdfjs-dist`'s `getDocument()` accepts a URL string directly, so no upstream refactor is needed.

---

### Task 1: Add `pdfjs-dist` dependency and wire its lazy Vite chunk

**Files:**
- Modify: `app/package.json`
- Modify: `app/package-lock.json` (via `npm install`)
- Modify: `app/vite.config.ts:38` (`globIgnores`), `app/vite.config.ts:119-123` (`manualChunks`)

**Interfaces:**
- Produces: a `pdfjs-dist` import that, once anything imports it, resolves to its own `pdf-viewer` output chunk and is excluded from the PWA precache manifest. Task 2 is the first thing that actually imports it.

- [ ] **Step 1: Install the dependency**

```bash
cd app && npm install pdfjs-dist@^5.7.284
```

Confirm `app/package.json`'s `dependencies` now has `"pdfjs-dist": "^5.7.284"` and `app/package-lock.json` was updated.

- [ ] **Step 2: Add the `pdf-viewer` manualChunks entry**

In `app/vite.config.ts`, inside `build.rollupOptions.output.manualChunks`, add the `pdfjs-dist` check alongside the existing jsPDF-family checks:

```ts
          manualChunks(id) {
            if (id.includes('jspdf-autotable')) return 'pdf-autotable';
            if (id.includes('pako')) return 'pdf-pako';
            if (id.includes('jspdf')) return 'pdf-core';
            if (id.includes('pdfjs-dist')) return 'pdf-viewer';

            if (id.includes('@zag-js')) return 'chakra-zag';
            if (id.includes('@chakra-ui')) return 'chakra-ui';
            if (id.includes('@emotion')) return 'chakra-emotion';

            if (id.includes('node_modules/react')) return 'react';
          },
```

- [ ] **Step 3: Add matching `globIgnores` patterns**

In the same file, extend `workbox.globIgnores`:

```ts
          globIgnores: [
            '**/pdf-core-*.js',
            '**/pdf-autotable-*.js',
            '**/pdf-pako-*.js',
            '**/pdf-viewer-*.js',
            '**/pdf.worker*.js',
          ],
```

The `pdf-viewer-*.js` pattern covers the `manualChunks`-split core bundle. The `pdf.worker*.js` pattern is a best-effort match for the worker asset emitted via `new URL('pdfjs-dist/build/pdf.worker.mjs', import.meta.url)` in Task 2 — Vite typically preserves the source basename before the content hash (e.g. `pdf.worker-<hash>.js`), but this is unconfirmed until a real build exists. **Task 3 re-verifies this pattern against the actual `dist/` output and adjusts it if the real filename doesn't match.**

- [ ] **Step 4: Sanity-build**

```bash
cd app && npm run build
```

Expected: succeeds. Nothing imports `pdfjs-dist` yet, so no `pdf-viewer` chunk will actually be emitted — this step just confirms the config edit didn't break the existing build.

- [ ] **Step 5: Commit**

```bash
git add app/package.json app/package-lock.json app/vite.config.ts
git commit -m "build(app): add pdfjs-dist as a lazy-loaded chunk"
```

---

### Task 2: Replace the iframe with pdf.js canvas rendering

**Files:**
- Modify: `app/src/features/calculator/components/PdfPreviewDialog.tsx`
- Create: `app/src/features/calculator/components/PdfPreviewDialog.test.tsx`

**Interfaces:**
- Consumes: `pdfjs-dist`'s `getDocument(url: string): { promise: Promise<PDFDocumentProxy> }`, `GlobalWorkerOptions.workerSrc: string`, `PDFDocumentProxy.getPage(n: number): Promise<PDFPageProxy>`, `PDFDocumentProxy.numPages: number`, `PDFDocumentProxy.destroy(): Promise<void>`, `PDFPageProxy.getViewport({ scale }): PageViewport` (with `.width`/`.height`), `PDFPageProxy.render({ canvas, viewport }): { promise: Promise<void> }`.
- Consumes: existing `PdfPreviewDialogProps` (unchanged — `open`, `blobUrl`, `isSharing`, `isDownloading`, `onCancel`, `onShare`, `onDownload`), existing i18n keys `calculator.pdfPreviewTitle`, `calculator.pdfPreviewUnsupported`, `calculator.pdfPreviewDownload`, `calculator.pdfPreviewShare`, `common.cancel`.
- Produces: same exported `PdfPreviewDialog` component name and prop signature — `GeneratePDFDialog.tsx` needs zero changes.

- [ ] **Step 1: Write the failing test file**

```tsx
// app/src/features/calculator/components/PdfPreviewDialog.test.tsx
import { describe, expect, it, vi } from 'vitest'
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
            render: () => ({ promise: Promise.resolve() }),
        })),
        destroy: vi.fn(async () => {}),
    }
}

const noop = () => {}

describe('PdfPreviewDialog', () => {
    it('shows no canvas or error text while the document is loading', () => {
        const load = deferred<unknown>()
        getDocumentMock.mockReturnValue({ promise: load.promise })

        const { container } = render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={noop}
                onShare={noop}
                onDownload={noop}
            />
        )

        expect(container.querySelectorAll('canvas')).toHaveLength(0)
        expect(screen.queryByText(/não consegue exibir o pdf aqui/i)).not.toBeInTheDocument()
    })

    it('renders one canvas per page once loaded', async () => {
        const load = deferred<unknown>()
        getDocumentMock.mockReturnValue({ promise: load.promise })

        const { container } = render(
            <PdfPreviewDialog
                open
                blobUrl="blob:fake"
                onCancel={noop}
                onShare={noop}
                onDownload={noop}
            />
        )

        load.resolve(makeFakeDoc(2))

        await waitFor(() =>
            expect(container.querySelectorAll('canvas')).toHaveLength(2)
        )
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
            render: () => ({ promise: Promise.reject(new Error('render failed')) }),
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

    it('calls onCancel when the cancel button is clicked and nothing is busy', async () => {
        getDocumentMock.mockReturnValue({ promise: new Promise(() => {}) })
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
    })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

```bash
cd app && npx vitest run src/features/calculator/components/PdfPreviewDialog.test.tsx
```

Expected: FAIL — the current iframe-based component never imports `pdfjs-dist`, so `getDocumentMock` is never called and no `<canvas>` elements ever appear; the "loading"/"one canvas per page"/error-fallback tests all fail.

- [ ] **Step 3: Replace the component implementation**

```tsx
// app/src/features/calculator/components/PdfPreviewDialog.tsx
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
                    'pdfjs-dist/build/pdf.worker.mjs',
                    import.meta.url,
                ).href;

                const doc = await pdfjsLib.getDocument(blobUrl).promise;
                if (cancelled) return;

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
                    <Dialog.Content maxH="90dvh" maxW="90vw">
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
```

Note on `canvasRefs.current[pageNumber - 1] = el`: eslint's `react-hooks` rule may flag the inline ref-callback assignment as "returns a value" (arrow body with `{ }` block returns `undefined`, which is fine) — if `npm run lint` (Step 5) flags it anyway, wrap as `ref={(el) => { canvasRefs.current[index] = el; }}` exactly as written above (already in block-body form, not a bare expression) to avoid an implicit non-`undefined` return.

- [ ] **Step 4: Run the tests to verify they pass**

```bash
cd app && npx vitest run src/features/calculator/components/PdfPreviewDialog.test.tsx
```

Expected: all 5 tests PASS.

- [ ] **Step 5: Lint and typecheck**

```bash
cd app && npm run lint && npx tsc -b
```

Expected: no errors. If `tsc` complains that `pdfjs-dist` has no type declarations reachable, confirm `app/tsconfig.json`'s `moduleResolution` is `bundler` or `node16`+ (required for `pdfjs-dist`'s `exports`/`types` field resolution) — if not, this is a pre-existing tsconfig gap to fix as part of this step, not a workaround.

- [ ] **Step 6: Run the full app test suite**

```bash
cd app && npm test
```

Expected: all tests pass, including `SPVCalculator.test.tsx` (unaffected — it never asserts on PDF preview internals, only that the "Generate PDF" triggers appear).

- [ ] **Step 7: Commit**

```bash
git add app/src/features/calculator/components/PdfPreviewDialog.tsx app/src/features/calculator/components/PdfPreviewDialog.test.tsx
git commit -m "feat(app): render PDF preview via pdf.js canvas instead of iframe"
```

---

### Task 3: Verify bundle output, chunk exclusion, and real-browser rendering

**Files:** none modified unless Step 2 finds the `globIgnores` worker pattern needs adjusting (in which case: modify `app/vite.config.ts` again).

**Interfaces:** none — this task only verifies Tasks 1–2's output.

- [ ] **Step 1: Production build**

```bash
cd app && npm run build
```

Expected: succeeds, now actually emitting a `pdf-viewer-*.js` chunk (and its worker asset) since `PdfPreviewDialog.tsx` imports `pdfjs-dist`.

- [ ] **Step 2: Confirm chunk names and measure gzipped size**

```bash
cd app && find dist -iname "pdf*" -exec sh -c 'echo -n "{}: "; gzip -c "{}" | wc -c' \;
```

Expected: a `pdf-viewer-<hash>.js` (core) and a worker file — Task 1 Step 3 guessed the name as `pdf.worker-<hash>.js`, based on Vite's usual "source basename + hash" convention for `new URL(..., import.meta.url)` assets; read the actual filename from this command's output and confirm both files exist. Gzipped sizes should land near the measured baseline from the design spec (core ≈120KB gzip, worker ≈355KB gzip) — if wildly different, something is wrong with the chunk split (e.g. worker got inlined into the core chunk instead of emitted separately).

If the worker's actual filename doesn't match the `**/pdf.worker*.js` pattern added in Task 1 Step 3, fix the pattern now and re-run this step.

- [ ] **Step 3: Confirm the PWA precache manifest excludes both chunks**

```bash
cd app && grep -o '"pdf[^"]*"' dist/sw.js
```

Expected: no output (or only matches inside a runtime-caching config, not the precache list) — confirming `globIgnores` actually excluded the chunk(s) from `workbox`'s injected precache manifest. If either chunk's filename shows up here, the corresponding `globIgnores` pattern in `app/vite.config.ts` needs correcting.

- [ ] **Step 4: Manual browser verification**

Use the `run-sator` skill to start the app dev server, then the `playwright-firefox` skill (this machine has no Chrome) to drive it:

1. Log in, fill the calculator form, calculate a result.
2. Click "Generate PDF", fill client data, submit.
3. Confirm the preview dialog shows a real rendered PDF page (not blank, not an error message) inside the dialog — a spinner briefly, then the canvas.
4. Resize the browser to a narrow mobile width (e.g. 390px) before opening the preview, confirm the page renders sharp (not blurry) and fits the dialog width.
5. Trigger a second calculation that produces a 2-area result (if the test data supports it) to confirm two stacked, scrollable canvases render — otherwise note in the report that only the 1-page case was verified live and the 2-page stacking was covered by the mocked test in Task 2 only.
6. Confirm Download and Share buttons still work from the new dialog.

Since Firefox always has `navigator.pdfViewerEnabled === undefined` (never triggered the old fallback anyway), this step's real-world value is confirming the *canvas* path itself works, not the standalone-PWA-Chrome scenario the spec is fixing — note this gap explicitly in the verification report rather than claiming full coverage.

- [ ] **Step 5: Commit any fixes from this task**

If Step 2 or Step 3 required a `globIgnores` pattern correction:

```bash
git add app/vite.config.ts
git commit -m "fix(app): correct pdf.js worker chunk glob pattern"
```

If no fixes were needed, skip this step — nothing to commit.
