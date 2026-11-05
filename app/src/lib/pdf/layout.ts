export type PdfLayout = 'mobile' | 'a4'

export const PDF_LAYOUTS: readonly PdfLayout[] = ['mobile', 'a4']
export const DEFAULT_PDF_LAYOUT: PdfLayout = 'mobile'
export const PDF_LAYOUT_STORAGE_KEY = 'sator-pdf-layout'

export type Padding = number | { top: number; right: number; bottom: number; left: number }

export interface PdfLayoutSpec {
  id: PdfLayout
  format: [number, number]
  pageWidth: number
  pageHeight: number
  marginX: number
  contentWidth: number
  // Onde o conteúdo recomeça após quebra de página, e quanto do pé da página é do rodapé.
  pageTopY: number
  bottomReserve: number
  lineHeightFactor: number
  // Pontos, com nomes dos papéis do M3 que representam.
  font: {
    eyebrow: number
    headline: number
    clientLabel: number
    clientValue: number
    date: number
    section: number
    verdict: number
    subsection: number
    body: number
    result: number
    note: number
    tableHead: number
    traceExpression: number
    footer: number
  }
  // Milímetros que uma linha quebrada avança onde o layout move o y à mão.
  leading: {
    headline: number
    verdict: number
    section: number
    subsection: number
    body: number
    note: number
    clientValue: number
    footer: number
  }
  space: {
    afterHeader: number
    titleToTable: number
    section: number
    band: number
    paragraph: number
    entry: number
    afterVerdict: number
    afterTable: number
    titleToText: number
  }
  header: {
    eyebrowY: number
    headlineY: number
    minHeight: number
    // Ao lado do título no A4; o celular não tem espaço ao lado dele.
    clientBox: 'side' | 'below'
    boxWidth: number
    boxGap: number
    boxPad: number
    // Linha de base do primeiro rótulo abaixo do topo da caixa, depois rótulo a valor e campo a campo.
    firstLabelY: number
    labelToValue: number
    fieldGap: number
    dateOffset: number
    bottomPad: number
    dateColor: 'text' | 'textLight'
  }
  table: {
    margin: number
    zebra: boolean
    dividers: boolean
    labelWidth: { indicator: number; detail: number; result: number }
    traceValueWidth: number
    pad: {
      detail: Padding
      comparison: Padding
      area: Padding
      result: Padding
      indicator: Padding
      head: Padding
      trace: Padding
    }
  }
  footer: {
    // Distância do pé da página à linha que abre o rodapé.
    top: number
    logoOffset: number
    logoHeight: number
    logoMaxWidth: number
    logoGap: number
    textOffset: number
    fill: boolean
    // Linhas em que o aviso de privacidade pode quebrar, e se este relatório o leva.
    noticeLines: number
    clientNotice: boolean
  }
  watermark: {
    targetArea: number
    maxWidth: number
    maxHeight: number
    spacing: number
  }
}

const A4_WIDTH = 210
const A4_HEIGHT = 297
// Área de tinta igual no A4; as outras páginas a escalam pela área, para a marca ocupar
// a mesma fração da página nas duas.
const A4_WATERMARK_AREA = 2200
const A4_WATERMARK_MAX_HEIGHT = 60

const A4: PdfLayoutSpec = {
  id: 'a4',
  format: [A4_WIDTH, A4_HEIGHT],
  pageWidth: A4_WIDTH,
  pageHeight: A4_HEIGHT,
  marginX: 14,
  contentWidth: 182,
  pageTopY: 20,
  bottomReserve: 24,
  lineHeightFactor: 1.15,
  font: {
    eyebrow: 11,
    headline: 22,
    clientLabel: 7,
    clientValue: 9.5,
    date: 8,
    section: 12,
    verdict: 13,
    subsection: 11,
    body: 9.5,
    result: 10.5,
    note: 8.5,
    tableHead: 8.5,
    traceExpression: 9,
    footer: 7,
  },
  leading: { headline: 8.5, verdict: 6, section: 5, subsection: 5, body: 5, note: 4, clientValue: 4, footer: 3.5 },
  space: { afterHeader: 10, titleToTable: 3, section: 6, band: 8, paragraph: 3, entry: 8, afterVerdict: 4, afterTable: 5, titleToText: 6 },
  header: {
    eyebrowY: 16, headlineY: 27, minHeight: 50, clientBox: 'side', boxWidth: 68, boxGap: 10, boxPad: 4,
    firstLabelY: 6.5, labelToValue: 4.5, fieldGap: 3.5, dateOffset: 9, bottomPad: 6, dateColor: 'textLight',
  },
  table: {
    margin: 14,
    zebra: true,
    dividers: false,
    labelWidth: { indicator: 82, detail: 125, result: 120 },
    traceValueWidth: 45,
    pad: {
      detail: 2.8,
      comparison: 2.5,
      area: 3,
      result: 3.5,
      indicator: 2.8,
      head: 2.5,
      trace: { top: 1, bottom: 1, left: 2, right: 2 },
    },
  },
  footer: { top: 20, logoOffset: 4, logoHeight: 10, logoMaxWidth: 36, logoGap: 7, textOffset: 18, fill: true, noticeLines: 1, clientNotice: false },
  watermark: { targetArea: A4_WATERMARK_AREA, maxWidth: 120, maxHeight: A4_WATERMARK_MAX_HEIGHT, spacing: 18 },
}

const MOBILE_WIDTH = 105
const MOBILE_HEIGHT = 187
const MOBILE_MARGIN_X = 8
const MOBILE_CONTENT_WIDTH = MOBILE_WIDTH - 2 * MOBILE_MARGIN_X
// As células têm padding lateral para uma célula tingida não colar no texto; a tabela
// começa esse tanto fora da margem para o texto alinhar com os títulos.
const MOBILE_CELL_PAD_X = 2
const MOBILE_AREA_RATIO = (MOBILE_WIDTH * MOBILE_HEIGHT) / (A4_WIDTH * A4_HEIGHT)

const cellPad = (y: number): Padding => ({ top: y, bottom: y, left: MOBILE_CELL_PAD_X, right: MOBILE_CELL_PAD_X })

// Tamanhos da escala tipográfica do M3 na escala da página de celular (1pt ≈ 1,2dp), nada
// abaixo de body-small (12sp, 10pt). O espaçamento anda de 2mm, cerca da grade de 8dp.
const MOBILE: PdfLayoutSpec = {
  id: 'mobile',
  format: [MOBILE_WIDTH, MOBILE_HEIGHT],
  pageWidth: MOBILE_WIDTH,
  pageHeight: MOBILE_HEIGHT,
  marginX: MOBILE_MARGIN_X,
  contentWidth: MOBILE_CONTENT_WIDTH,
  pageTopY: 16,
  bottomReserve: 25,
  lineHeightFactor: 1.45,
  font: {
    eyebrow: 10,
    headline: 20,
    clientLabel: 10,
    clientValue: 11.5,
    date: 10,
    section: 13,
    verdict: 14,
    subsection: 12,
    body: 11.5,
    result: 13,
    note: 10,
    tableHead: 10,
    traceExpression: 10.5,
    footer: 10,
  },
  leading: { headline: 9, verdict: 7, section: 7, subsection: 6, body: 6, note: 5, clientValue: 6, footer: 4.5 },
  space: { afterHeader: 8, titleToTable: 4, section: 8, band: 8, paragraph: 4, entry: 10, afterVerdict: 6, afterTable: 6, titleToText: 8 },
  header: {
    eyebrowY: 14, headlineY: 24, minHeight: 40, clientBox: 'below', boxWidth: MOBILE_CONTENT_WIDTH, boxGap: 0, boxPad: 4,
    firstLabelY: 7, labelToValue: 6, fieldGap: 2, dateOffset: 8, bottomPad: 8, dateColor: 'text',
  },
  table: {
    margin: MOBILE_MARGIN_X - MOBILE_CELL_PAD_X,
    zebra: false,
    dividers: true,
    labelWidth: { indicator: 33, detail: 44, result: 42 },
    traceValueWidth: 30,
    pad: {
      detail: cellPad(3),
      comparison: cellPad(3),
      area: cellPad(3),
      result: cellPad(4),
      indicator: cellPad(3),
      head: cellPad(2),
      trace: { top: 1, bottom: 1, left: MOBILE_CELL_PAD_X, right: MOBILE_CELL_PAD_X },
    },
  },
  // Uma linha sob os logos: os 27mm antigos guardavam uma linha quebrada e espaço vazio,
  // um quinto da tela do celular em toda página.
  footer: { top: 20, logoOffset: 2, logoHeight: 8, logoMaxWidth: 30, logoGap: 6, textOffset: 14.5, fill: false, noticeLines: 2, clientNotice: false },
  watermark: {
    targetArea: A4_WATERMARK_AREA * MOBILE_AREA_RATIO,
    maxWidth: MOBILE_CONTENT_WIDTH,
    maxHeight: A4_WATERMARK_MAX_HEIGHT * Math.sqrt(MOBILE_AREA_RATIO),
    spacing: 8,
  },
}

export function pdfLayoutSpec(layout: PdfLayout): PdfLayoutSpec {
  return layout === 'a4' ? A4 : MOBILE
}

// O aviso fica sob o texto do rodapé, então o rodapé e a reserva crescem para contê-lo.
export function withClientNotice(spec: PdfLayoutSpec, carriesClient: boolean): PdfLayoutSpec {
  if (!carriesClient) return spec
  const extra = spec.footer.noticeLines * spec.leading.footer
  return {
    ...spec,
    bottomReserve: spec.bottomReserve + extra,
    footer: { ...spec.footer, top: spec.footer.top + extra, clientNotice: true },
  }
}

function isPdfLayout(value: unknown): value is PdfLayout {
  return PDF_LAYOUTS.some((layout) => layout === value)
}

export function readPdfLayout(): PdfLayout {
  try {
    const stored = window.localStorage.getItem(PDF_LAYOUT_STORAGE_KEY)
    return isPdfLayout(stored) ? stored : DEFAULT_PDF_LAYOUT
  } catch (error) {
    console.warn('Could not read the PDF layout choice; using the phone page:', error)
    return DEFAULT_PDF_LAYOUT
  }
}

export function writePdfLayout(layout: PdfLayout): void {
  try {
    window.localStorage.setItem(PDF_LAYOUT_STORAGE_KEY, layout)
  } catch (error) {
    console.warn('Could not remember the PDF layout choice:', error)
  }
}

// O jsPDF não tem layout de fluxo: um bloco escrito além da borda da página se perde.
export function ensureRoom(
  doc: import('jspdf').jsPDF,
  y: number,
  needed: number,
  layout: PdfLayoutSpec,
): number {
  const usableBottom = layout.pageHeight - layout.bottomReserve
  if (y + needed <= usableBottom) return y
  doc.addPage()
  return layout.pageTopY
}
