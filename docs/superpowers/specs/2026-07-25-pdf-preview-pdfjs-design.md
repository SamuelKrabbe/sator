# Replace iframe PDF preview with pdf.js canvas rendering

Date: 2026-07-25
Status: brainstorming complete, spec finalized — ready for implementation plan

## Problem

`app/src/features/calculator/components/PdfPreviewDialog.tsx` renders the
generated PDF via `<iframe src={blobUrl}>`, relying on the browser having a
native PDF viewer registered for embedded content. This breaks for the
project's primary user base: most users install the app as a PWA and use
Chrome on Android. Chrome strips its embedded PDF-viewer plugin in
standalone display mode (`public/manifest.webmanifest` sets
`"display": "standalone"`), so `navigator.pdfViewerEnabled` comes back
`false` and the iframe shows either a blank frame or the OS's generic
"can't display / Abrir" fallback.

A prior fix (commit `15a16ac`) papered over this by detecting
`navigator.pdfViewerEnabled === false` and swapping the iframe for a text
message pointing at the existing Baixar/Compartilhar buttons. That avoids a
broken-looking blank dialog but doesn't give the primary user base an actual
preview. This spec replaces that workaround with a real one.

## Decided (approved during brainstorming)

- **Inline preview, not a hand-off.** The PDF must render inside the
  existing dialog, matching today's desktop behavior — not open in a new
  tab/window and rely on Chrome's full-page native viewer there.
- **One rendering path everywhere, not a fallback.** Replace the iframe
  entirely, for all platforms/browsers, rather than keeping the iframe for
  desktop and only falling back to a custom renderer when
  `pdfViewerEnabled` is false. Simpler to maintain, consistent UX, no more
  platform-detection branching. This also means the `navigator
  .pdfViewerEnabled` check and the "unsupported browser" fallback text
  added in commit `15a16ac` are removed — superseded by this spec.
- **Renderer: `pdfjs-dist`, rendered to `<canvas>`.** Canvas rendering works
  identically regardless of what the OS/browser's native PDF plugin
  supports, which is the whole point — it sidesteps the standalone-PWA
  plugin gap instead of working around it.
- **Multi-page handling: stack all pages, scroll.** The generated PDF is
  usually 1 page, occasionally 2 (e.g. when area-specific results are
  included) — never more in practice. Render every page as its own
  `<canvas>`, stacked vertically inside the dialog's existing
  `scrollBehavior="inside"` body. No pagination UI (Previous/Next) — not
  worth building for a case that tops out at 2 pages.
- **Lazy-loaded, own chunk.** `pdfjs-dist` (and its worker) must not bloat
  the main bundle or get precached by the service worker. Follow the exact
  pattern already established for jsPDF/autotable/pako in
  `app/vite.config.ts`:
  - `manualChunks`: add a `pdf-viewer` (or similar) entry matching on
    `pdfjs-dist`.
  - `workbox.globIgnores`: add the new chunk's glob pattern(s) alongside
    the existing `**/pdf-core-*.js`, `**/pdf-autotable-*.js`,
    `**/pdf-pako-*.js` entries.
  - The worker itself (`pdfjs-dist/build/pdf.worker.mjs`) needs its own
    entry too, loaded via `new URL(..., import.meta.url)` per pdf.js's
    standard Vite integration — confirm this produces a separate,
    similarly-ignored chunk rather than getting inlined.
  - Both jsPDF (building the PDF) and pdfjs-dist (previewing it) are
    already/newly lazy-imported only when the preview dialog is opened, so
    neither cost is paid on initial page load.

## Resolved design decisions (follow-up session)

1. **Version pin: `pdfjs-dist@5.7.284`.** The `6.x` line requires Node
   `>=22.13.0`, but `app-ci.yml` and local dev pin Node 20. The `5.x` line
   (`engines: { node: '>=20' }`) matches the current toolchain with zero CI
   changes. Use the latest `5.x` release.
2. **API surface.** ESM entry `pdfjs-dist` (`build/pdf.mjs`), worker file
   `pdfjs-dist/build/pdf.worker.mjs`:
   - `GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.mjs', import.meta.url).href`
     (worker resolved as its own asset URL, not inlined — the implementation
     plan must confirm Vite emits it as a separate chunk, matching the
     `manualChunks`/`globIgnores` requirements in "Decided" above).
   - `const doc = await getDocument(blobUrl).promise` — `getDocument()` accepts
     a URL string directly (fetches it internally), so the existing
     `blobUrl` prop (an object URL from `GeneratePDFDialog.tsx`'s
     `URL.createObjectURL(built.doc.output('blob'))`) can be passed straight
     through with no upstream refactor and no manual `ArrayBuffer` fetch.
   - `const page = await doc.getPage(pageNumber)` (1-indexed; loop
     `1..doc.numPages`)
   - `const viewport = page.getViewport({ scale })`
   - `await page.render({ canvas, viewport }).promise` — use the `canvas`
     param (a `HTMLCanvasElement`), not `canvasContext`. In 5.x,
     `canvasContext` is documented as back-compat only; `canvas` is the
     current recommended form.
3. **Render resolution / DPR.** Scale factor computed once, at dialog open:
   `scale = (dialogContentWidth / pageWidthAtScale1) * window.devicePixelRatio`.
   No recalculation on resize/orientation change — YAGNI for a modal that
   isn't typically resized while open.
4. **Loading state.** Chakra `Spinner` centered in the dialog body while
   `getDocument(...).promise` and the per-page `render(...).promise` calls
   are in flight, replacing today's instant (or blank) iframe swap.
5. **Error handling / fallback.** Wrap the parse/render calls in try/catch.
   On failure, render the existing `pdfPreviewUnsupported` i18n string (the
   same text added in commit `15a16ac`), but now used purely as an
   error-path fallback — the `navigator.pdfViewerEnabled` platform-detection
   check that previously gated it is removed per the "one rendering path"
   decision above.
6. **Testing.** No jsdom/vitest coverage of the actual pdf.js render —
   consistent with the existing precedent in `SPVCalculator.test.tsx`
   ("jsPDF/canvas rendering isn't meaningfully assertable under jsdom"; the
   `canvas` npm package required for real canvas support under jsdom isn't
   installed). Tests cover dialog open/close wiring and button states only;
   actual rendering is manual/browser-verified.
7. **Bundle size — measured, not estimated.** Downloaded the `5.7.284`
   tarball and measured real gzipped sizes:
   `build/pdf.min.mjs` (core) = 121KB gzip, `build/pdf.worker.min.mjs` =
   355KB gzip, combined ≈ 476KB gzip. This is roughly 4x the existing
   jsPDF+autotable+pako stack (≈120-140KB gzip combined) — bigger than the
   original "same order of magnitude" guess, driven by the worker's
   font/codec parsing code, which pdf.js does not ship a slimmer variant of.
   Accepted as-is: both chunks are lazy-loaded only when the preview dialog
   opens, excluded from service-worker precache (see `globIgnores` below),
   and pdf.js is the standard choice for canvas-based PDF rendering — no
   lighter alternative exists that isn't itself a thin wrapper around it.

## Out of scope

- Zoom/pan/print controls inside the preview (native iframe/PDF-viewer
  affordances are lost by moving to canvas; not requested, not addressing
  it here).
- Any change to how the PDF is *built* (`app/src/lib/pdf/pdf.ts` — jsPDF
  document construction, watermark opacity fix from commit `15a16ac`,
  etc.) — this spec only touches how the already-built PDF is *previewed*.
- Admin app — this dialog only exists in `app/`.
