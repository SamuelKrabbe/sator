# Feedback: Sugestões (Dev Sator API, 2026-07-25)

Source: 7 feedback emails from client-facing calculator (`app/`). Ordered easiest → hardest.
Status: [ ] pending, [x] done.

## 1. [x] PDF title: "RECOMENDAÇÃO TÉCNICA" + cultivar/line
Original: "Trocar o titulo do PDF para RECOMENDAÇÃO TÉCNICA embaixo CULTIVAR PADRÃO"

Spec:
- Replace header title (currently `__APP_NAME__`) with "RECOMENDAÇÃO TÉCNICA", translated per language (new `pdf.title` key, pt/en/es).
- Remove the subtitle line entirely (`pdf.subtitle` — "Análise de Sementes Puras e Viáveis" — key removed, only used once).
- In its place, print the cultivar name + line used in the calculation (e.g. "TMG 7062 — Podium"), reusing existing `calculator.lineOther` label for the custom-line case.
- File: `app/src/lib/pdf/pdf.ts` (~line 106-111), `app/src/i18n/translations/{pt,en,es}.ts`.

## 2. [x] US$ instead of $ for en/es currency
Original: "Colocar US$ na calculadora"

Spec:
- `app/src/utils/formatting.ts` `formatCurrency`: en/es branch currently uses `Intl.NumberFormat(..., {style:'currency', currency:'USD'})`, which renders bare "$". Switch to manual `'US$ ' + toLocaleString(...)` (mirrors the existing `R$` branch), and fix the NaN fallback `'$ -'` → `'US$ -'`.
- `app/src/features/calculator/components/NumericFields.tsx` line 15: `currencySymbol = language === 'pt' ? 'R$' : '$'` → `'US$'`. This feeds the price-per-kg field label via `t('calculator.pricePerKgLabel', {currencySymbol})`.
- No exchange-rate conversion — same number, just correct symbol. Confirmed no other literal `$` in the app.

## 3. [x] PMS field always visible, editable only when "Outro"
Original: "deixar o campo pms sempre visivel, e só permitir editalo quando outro selecionado"

Spec:
- Currently the PMS input only renders when `cultivarLine === 'other'` (`SPVCalculator.tsx` line 111).
- Change: always show the PMS field. When line is `podium`/`golden`, show it read-only with the value looked up from the selected cultivar (`pms_podium`/`pms_golden`, already available via `useCultivars`/`getPMS`). When `other`, keep it editable as today.
- File: `app/src/features/calculator/components/SPVCalculator.tsx`.

## 4. [x] Scroll focused input above mobile keyboard
Original: "Melhor UX trazendo o campo de input para a vista do usuário"
Clarified: every input — when user types and taps "next" to advance, the newly focused input stays below the fold and the phone's virtual keyboard covers it.

Spec:
- Two places programmatically `.focus()` the next field on Enter/next: `NumericFields.tsx` `handleKeyDown` (line ~43) and `SPVCalculator.tsx` `handleCustomInputKeyDown` (line ~50).
- After `.focus()`, also call `scrollIntoView({ block: 'center', behavior: 'smooth' })` on the newly focused element (likely needs a short delay/`requestAnimationFrame` so it runs after the mobile keyboard resize, not before).

## 4b. [x] Redundant "Generate PDF" button (ad-hoc, not from original emails)
Added mid-session: PDF trigger was only a small icon button in the results card
header, easy to miss on mobile. Added a second, full-width pasture-green button
below the area-specific calculation block (`SPVResult.tsx`), mirroring the
"Calcular Resultados" button style. `GeneratePdfDialog` got a `variant: 'compact' | 'full'`
prop; both triggers share the same dialog/state pattern independently.

## 5. [ ] PDF preview before share/download
Original: "Permitir visualizar o pdf antes de compartilhá-lo"
Clarified: user asked for UX recommendation.

Spec (recommended: in-app preview modal, not new-tab):
- New-tab breaks the existing hybrid share flow (`navigator.share` needs to fire from a user gesture on the original page with the `File` object in hand; a separate tab loses that context and mobile browsers often just re-download the PDF instead of previewing it).
- Instead: split `generateAndDownloadPDF` into (a) build the `jsPDF` doc/blob, (b) a confirm step. Show the blob in a modal (`<iframe>` over an object URL, or Chakra `Dialog` with an embed), with "Cancelar" / "Compartilhar" buttons. "Compartilhar" runs the existing share-or-download logic (still same click, so the user gesture requirement is satisfied).
- File: `app/src/lib/pdf/pdf.ts` (split function), new component e.g. `app/src/features/calculator/components/PdfPreviewDialog.tsx`, wire-up in whatever currently calls `generateAndDownloadPDF`.

## 6. [ ] Export "especificações técnicas" (cultivar details) as PNG
Original: "Permitir enviar as especificações técnicas como imagem ou pdf para cliente"
Clarified: not the calculation PDF — a screenshot of the cultivar-details component (title + sources included), as PNG.

Spec:
- Needs a DOM-to-image library — none currently in `app/` (`jspdf`/`jspdf-autotable` only render programmatically, they don't rasterize arbitrary DOM). Likely `html2canvas` or `modern-screenshot`. Flagging: this is a new dependency, not just a code change.
- Capture the cultivar-details component subtree (need to confirm exact component — likely under `app/src/features/cultivars/`) including its title and source citations, export as PNG, feed into the same share-or-download hybrid path already used for the PDF.
- Needs its own scoping pass once we get here (which component exactly, trigger button placement).

## 7. [ ] "Permitir comparação" (cultivar comparison)
Original: email body cut off in screenshot — snippet only shows "permitir comparação [...]".
Status: blocked, need full email text from user before scoping or ordering this one for real.
