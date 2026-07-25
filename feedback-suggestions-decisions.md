# Decisions log: feedback-suggestions.md items 5-7 (2026-07-25)

Implemented items 5 and 6 from `feedback-suggestions.md` autonomously while
you were away. Item 7 stays blocked (unchanged). Below: every judgment call
made, why, and how to revert if you don't like it.

## Item 5: PDF preview modal

**Q: On "Cancelar" in the preview modal, does the flow return to the
client-data dialog (name/farm fields) or close entirely?**
A: Closes entirely (clientData is preserved until a successful share, only
cleared then). Re-opening "Gerar PDF" reopens the client-data dialog with
whatever was typed before.
Why: spec only asked for two buttons ("Cancelar"/"Compartilhar"), didn't
describe a back-and-forth flow. Full close is the simpler behavior and
matches how the existing dialog's own "Cancelar" already worked.
Revert: in `app/src/features/calculator/components/GeneratePDFDialog.tsx`,
change `closePreview` (used as `onCancel`) to also call `setIsOpen(true)`
if you want it to reopen the client-data dialog instead.

**Q: Split point for `generateAndDownloadPDF`?**
A: Split into `buildPdfDocument()` (builds the jsPDF doc + filename + share
text, no side effects) and `shareOrDownloadPdf()` (the hybrid
share-sheet-or-download action). `GeneratePDFDialog` calls the first to get
a blob for the `<iframe>` preview, the second only after "Compartilhar".
Why: this is exactly the split the spec asked for ("build blob" / "confirm
step").
Files: `app/src/lib/pdf/pdf.ts`,
`app/src/features/calculator/components/PdfPreviewDialog.tsx` (new).
Revert: `git diff app/src/lib/pdf/pdf.ts` to see the old single-function
version; `git rm` the new `PdfPreviewDialog.tsx` and inline the old call in
`GeneratePDFDialog.tsx`.

## Item 6: Export cultivar details as PNG

**Q: Which DOM-to-image library?**
A: `modern-screenshot` (zero-dependency, 4.7.0), not `html2canvas`.
Why: `html2canvas` manually re-implements CSS parsing and is well known to
choke on modern color functions (`oklch`, `color-mix`) that CSS-in-JS
theming systems like Chakra/Panda can emit — real risk of a silent broken
render. `modern-screenshot` (like `html-to-image`) renders via an SVG
`foreignObject`, so the actual browser paints the DOM — no CSS
reimplementation, no oklch problem. It's also a single package with no
further dependencies (confirmed via `package-lock.json` diff — one line
added).
Revert: `npm uninstall modern-screenshot` in `app/`, remove the dynamic
`import('modern-screenshot')` in
`app/src/features/cultivars/components/CultivarDetails.tsx`.

**Q: What exactly gets captured?**
A: Only the technical-specs body content (`Drawer.Body`'s inner `Stack` —
performance indicators, technical specs grid, and the EMBRAPA/Unipasto
source footer). The cultivar name + "Full cultivar details" subtitle
(the title) is drawn directly onto the output `<canvas>` with Canvas 2D
`fillText`, not screenshotted, then composited above the captured specs
image. The header's icon buttons (export/close) and the drawer's "Close"
footer button are excluded entirely — never part of either capture.
Why: `Drawer.Body` scrolls internally under a fixed-height `Drawer.Content`
(`overflow: hidden`); capturing `Drawer.Content` wholesale only grabbed the
visible viewport slice and cut off everything below the fold — including
the source citations, which the spec explicitly required. Capturing the
inner `Stack` directly instead gets its full natural (un-clipped) height.
The title lives in a sibling subtree (`Drawer.Header`), so it can't be
captured in the same pass without DOM restructuring; first tried
`domToCanvas` on the title's DOM node too, but it consistently clipped the
top of the text (verified visually, screenshots in this session) — some
interaction between the library's bounding-box math and this element's
line-height/font-weight. Direct `fillText` sidesteps that failure mode
entirely and is simpler.
File: `app/src/features/cultivars/components/CultivarDetails.tsx` —
`handleExportImage`.
Revert/adjust: if you want the header buttons included, or want the title
DOM-captured instead of drawn, this is the function to change — it's
short and isolated.

**Q: Where does the trigger button live?**
A: New icon button (`LuImageDown`) in the `Drawer.Header`, immediately left
of the existing "Close" (X) button.
Why: the spec flagged trigger placement as unscoped ("needs its own
scoping pass"). Header, next to the existing close action, is the most
discoverable spot without disturbing the drawer's footer ("Close" button
stays the sole full-width footer action).
Revert: move the `IconButton` block in the same file to wherever you'd
rather have it (e.g. next to "Fonte: EMBRAPA" in the source footer).

**Q: Reused vs. duplicated the PDF's share-or-download hybrid logic?**
A: Extracted the hybrid share-sheet-or-download logic (previously inlined
in `shareOrDownloadPdf`) into a new generic
`app/src/lib/share/shareOrDownloadFile.ts` (`shareOrDownloadFile({ blob,
filename, mimeType, shareTitle, shareText })`). Also extracted the
filename-sanitizing regex (`sanitizeForFilename`) that pdf.ts already had,
into `app/src/lib/share/sanitizeFilename.ts`, so both the PDF and PNG
export paths use the identical function instead of two copies.
Why: the spec explicitly asked to "feed into the same share-or-download
hybrid path already used for the PDF" — this is that reuse, done as an
extraction rather than a duplicate.
Files: `app/src/lib/share/` (new), `app/src/lib/pdf/pdf.ts` (now calls the
generic helper instead of inlining it).
Revert: `git diff app/src/lib/pdf/pdf.ts app/src/lib/share/` — the PDF
behavior is unchanged (same share title/text, same fallback-to-download),
just routed through the shared helper.

## Item 7: cultivar comparison

Untouched — still genuinely blocked on the cut-off email text, as noted in
`feedback-suggestions.md`. No scoping possible without the full "permitir
comparação [...]" content.

## Verification done

- `app/`: `npx tsc -b --noEmit`, `npm test` (11 tests, all pass), `npm run
  build` (production build succeeds) — all clean. `npm run lint` has 5
  pre-existing errors in `color-mode.tsx`/`toaster.tsx`, unrelated to this
  session's changes (confirmed via `git status` — those files aren't
  touched here).
- Both new flows (PDF preview → share, cultivar PNG export → share) driven
  end-to-end in a real Firefox instance via Playwright, against a
  temporary fixture-data harness swapped into `app/src/main.tsx` and
  restored byte-for-byte afterward (diffed against a backup to confirm).
  Confirmed: PDF preview renders the `<iframe>` and completes the
  share/download step; PNG export produces a correctly-composited image
  (title + indicators + specs + EMBRAPA/Unipasto source logos, nothing
  clipped, no header chrome) and completes the download-fallback path.
