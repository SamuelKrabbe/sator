# Replace iframe PDF preview with pdf.js canvas rendering

Date: 2026-07-25
Status: brainstorming paused mid-way — architecture approved, remaining sections to be finished in a follow-up session before writing the implementation plan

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

## Open questions for the follow-up session

These were not yet covered when brainstorming paused and must be resolved
before writing the implementation plan:

1. **Render resolution / DPR.** Canvas rendering needs an explicit scale
   factor — rendering at CSS pixel size looks blurry on mobile Retina/high-DPI
   screens. Need to decide the scale calculation (e.g. dialog content width
   ÷ PDF page width, multiplied by `window.devicePixelRatio`) and whether it
   recalculates on resize/orientation change (likely: no, YAGNI for a modal
   that isn't typically resized while open) or only once at open time.
2. **Loading state.** Parsing + rendering isn't instant — needs a spinner/
   placeholder in the dialog body while pdf.js loads and renders, replacing
   today's instant (or blank) iframe swap.
3. **Error handling / fallback.** What happens if pdf.js fails to parse or
   render (should be rare since we generate the PDF ourselves, but the
   render call should still be wrapped and degrade to *something* rather
   than a silently blank dialog — likely: fall back to the same "use
   Baixar/Compartilhar" message this spec is otherwise removing, but only
   as an error path, not a platform-detection path).
4. **Bundle size gut-check.** Confirm actual gzipped size of
   `pdfjs-dist`'s core + worker chunks once wired up, to make sure this is
   a reasonable trade-off (expected: comparable order of magnitude to the
   existing jsPDF/autotable/pako chunks, in the low hundreds of KB
   gzipped) — no hard budget was set, but worth eyeballing before calling
   the design final.
5. **Testing.** Existing project convention (see
   `SPVCalculator.test.tsx`'s comment: "clicking 'Generate PDF' — jsPDF/
   canvas rendering isn't meaningfully assertable under jsdom") already
   excludes real PDF rendering from the vitest/jsdom suite. Confirm the
   same applies here (pdf.js rendering to a real `<canvas>` 2D context
   isn't meaningfully testable under jsdom without the `canvas` npm
   package, which isn't installed) — likely: no automated test for the
   actual render, manual/browser verification only, consistent with
   existing precedent.
6. **Exact pdf.js API surface** to use (`getDocument()`, `page.render()`,
   `page.getViewport()`) and version pin — not yet checked against the
   currently-installed toolchain (Vite 7, no `pdfjs-dist` dependency yet).

## Out of scope

- Zoom/pan/print controls inside the preview (native iframe/PDF-viewer
  affordances are lost by moving to canvas; not requested, not addressing
  it here).
- Any change to how the PDF is *built* (`app/src/lib/pdf/pdf.ts` — jsPDF
  document construction, watermark opacity fix from commit `15a16ac`,
  etc.) — this spec only touches how the already-built PDF is *previewed*.
- Admin app — this dialog only exists in `app/`.
