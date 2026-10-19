import { formatValue, formatPercentage, formatCurrency, formatDeltaPercent } from '@/utils/formatting';
import { parseCalculatedNumber } from '@/utils/numbers';
import { dictionaries, lookup, interpolate, LOCALE_BY_LANGUAGE, type Language, type DictKey } from '@/i18n';
import { sanitizeForFilename } from '@/lib/share';
import {
  INDICATOR_LABEL_KEY,
  buildComparisonReport,
  computeComparisonMetrics,
  comparisonLabelsById,
  formatIndicator,
  rowScale,
  breakEvenPricePerKg,
  buildCalculationTrace,
  type ComparisonEntry,
  type ClientData,
} from '@/features/calculator';
import { buildComparisonPdfMessage } from '@/features/calculator/utils/shareText';
import type { FooterItem } from '@/features/footer/types';
import type { WatermarkData, WatermarkFallbacks } from './types';
import { PDF_COLORS, drawHeader, drawWatermarksAndFooter } from './chrome';
import { DEFAULT_PDF_LAYOUT, ensureRoom, pdfLayoutSpec, withClientNotice, type PdfLayout, type PdfLayoutSpec } from './layout';
import { tableBase, tableStartNeed, targetRow } from './tables';
import type { BuiltPdf } from './pdf';

declare const __APP_NAME__: string

const WINNER_FILL: [number, number, number] = [222, 243, 229]

// The same argument the screen makes, in the same order: verdict, indicators,
// prose, then the inputs behind it.
export async function buildComparisonPdf(
  a: ComparisonEntry,
  b: ComparisonEntry,
  clientData: ClientData,
  watermarkData: WatermarkData,
  watermarkFallbacks: WatermarkFallbacks,
  language: Language,
  footerItems?: FooterItem[],
  layout: PdfLayout = DEFAULT_PDF_LAYOUT,
): Promise<BuiltPdf | null> {
  const t = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries[language], key), params)
  const locale = LOCALE_BY_LANGUAGE[language]

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const spec = withClientNotice(
    pdfLayoutSpec(layout),
    Boolean(clientData.clientName.trim() || clientData.farmName.trim()),
  )
  const { marginX, font, leading, space } = spec
  const doc = new jsPDF({ compress: true, format: spec.format })
  doc.setLineHeightFactor(spec.lineHeightFactor)
  const colors = PDF_COLORS

  const labels = comparisonLabelsById([a, b], t, language)
  // A PDF is read away from the app with no legend to scroll back to, so the
  // letter never travels alone here — it always carries what it stands for.
  const named = (entry: ComparisonEntry) => {
    const label = labels[entry.id]
    if (!label.chip) return label.full
    return `${label.chip} · ${label.detail ?? label.full}`
  }
  const labelA = named(a)
  const labelB = named(b)
  // The prose is read on its own page; a bare letter there has nothing nearby
  // to resolve it against.
  const pdfLabels = Object.fromEntries(
    Object.entries(labels).map(([id, label]) => [id, { ...label, short: named({ id } as ComparisonEntry) }]),
  )
  const metrics = computeComparisonMetrics(a, b, language)

  const { headerHeight } = drawHeader(doc, `${labelA} × ${labelB}`, clientData, t, locale, spec)

  let currentY = headerHeight + space.afterHeader

  const winner =
    metrics.overallWinner === 'a' ? a : metrics.overallWinner === 'b' ? b : null

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(font.verdict)
  doc.setTextColor(...colors.accent)
  const verdictLines = doc.splitTextToSize(
    winner
      ? t('comparison.verdictWinner', { cultivar: named(winner) })
      : t('comparison.verdictTie'),
    spec.contentWidth,
  )
  doc.text(verdictLines, marginX, currentY)
  currentY += verdictLines.length * leading.verdict + space.afterVerdict

  if (metrics.methodsDiffer) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(font.note)
    doc.setTextColor(...colors.textLight)
    const basisNote = doc.splitTextToSize(t('comparison.basisNote'), spec.contentWidth)
    doc.text(basisNote, marginX, currentY)
    currentY += basisNote.length * leading.note + 2
  }

  const valueWidth = (spec.pageWidth - 2 * spec.table.margin - spec.table.labelWidth.indicator) / 2
  const indicatorRows = metrics.indicators.filter(
    (indicator) => indicator.key !== 'pvsAdvantage' && indicator.key !== 'plantsAdvantage',
  )

  const indicatorCells = (indicator: (typeof indicatorRows)[number]) => [
    t(INDICATOR_LABEL_KEY[indicator.key]),
    formatIndicator(indicator.key, indicator.a, language, locale, rowScale(indicator.a, indicator.b)),
    formatIndicator(indicator.key, indicator.b, language, locale, rowScale(indicator.a, indicator.b)),
  ]

  // The title, the head and the first row must fit; the rest of the table flows on with its head repeated.
  currentY = ensureRoom(
    doc,
    currentY,
    space.titleToTable +
      tableStartNeed(
        doc,
        [spec.table.labelWidth.indicator, valueWidth, valueWidth],
        { cells: indicatorCells(indicatorRows[0]), fontSize: font.body, pad: spec.table.pad.indicator },
        { cells: ['', labelA, labelB], fontSize: font.tableHead, pad: spec.table.pad.head },
      ),
    spec,
  )
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(font.section)
  doc.setTextColor(...colors.text)
  doc.text(t('comparison.indicatorsTitle'), marginX, currentY)

  // The advantage rows restate two rows above them, exactly as on screen.
  const rows = indicatorRows

  autoTable(doc, {
    ...tableBase(spec),
    startY: currentY + space.titleToTable,
    // The section title above already names the table.
    head: [[
      '',
      { content: labelA, styles: { halign: 'right' } },
      { content: labelB, styles: { halign: 'right' } },
    ]],
    body: rows.map(indicatorCells),
    headStyles: { fontSize: font.tableHead, textColor: colors.textLight, fontStyle: 'bold', cellPadding: spec.table.pad.head },
    bodyStyles: { fontSize: font.body, textColor: colors.text, cellPadding: spec.table.pad.indicator },
    columnStyles: {
      0: { cellWidth: spec.table.labelWidth.indicator, fontStyle: 'bold', textColor: colors.textLight },
      // Fixed, or a long cultivar name in the head takes the width a figure needs and wraps "R$ 300,00".
      1: { cellWidth: valueWidth, halign: 'right' },
      2: { cellWidth: valueWidth, halign: 'right' },
    },
    // Tinting the winning cell is the whole argument; a reader scanning the
    // table must not have to compare two numbers per row themselves.
    didParseCell: (data) => {
      if (data.section !== 'body' || data.column.index === 0) return
      const indicator = rows[data.row.index]
      const isWinner = indicator.winner === (data.column.index === 1 ? 'a' : 'b')
      if (isWinner) {
        data.cell.styles.fillColor = WINNER_FILL
        data.cell.styles.fontStyle = 'bold'
      }
    },
  })

  currentY = doc.lastAutoTable.finalY + space.afterTable

  const breakEven = breakEvenPricePerKg(a, b, language)
  if (breakEven) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(font.note)
    doc.setTextColor(...colors.textLight)
    const breakEvenNote = doc.splitTextToSize(
      t('comparison.breakEvenNote', {
        cultivar: named(breakEven.side === 'a' ? a : b),
        price: formatCurrency(breakEven.price, language),
      }),
      spec.contentWidth,
    )
    doc.text(breakEvenNote, marginX, currentY)
    currentY += breakEvenNote.length * leading.note + 4
  }

  const paragraphs = buildComparisonReport(
    metrics,
    a,
    b,
    t,
    (key, value) => formatIndicator(key, value, language, locale),
    (value) => formatDeltaPercent(value, locale),
    pdfLabels,
  )

  currentY = ensureRoom(doc, currentY, 40, spec)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(font.section)
  doc.setTextColor(...colors.text)
  doc.text(t('comparison.reportTitle'), marginX, currentY)
  currentY += space.titleToText

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(font.body)
  doc.setTextColor(...colors.text)
  for (const paragraph of paragraphs) {
    const lines = doc.splitTextToSize(paragraph, spec.contentWidth)
    currentY = ensureRoom(doc, currentY, lines.length * leading.body + 4, spec)
    doc.text(lines, marginX, currentY)
    currentY += lines.length * leading.body + space.paragraph
  }

  currentY += space.paragraph

  for (const entry of [a, b]) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(font.section)
    const label = labels[entry.id]
    // A long cultivar name must wrap, not run off the page.
    const heading = doc.splitTextToSize(
      label.chip ? `${label.chip} · ${label.full}${label.detail ? ` · ${label.detail}` : ''}` : label.full,
      spec.contentWidth,
    )
    const rows = calculationRows(entry, t, language, locale)
    const tableWidth = spec.pageWidth - 2 * spec.table.margin
    // Only the heading, the table's first row and its margin need to fit: autoTable carries the
    // rest over itself, and demanding room for the whole table wastes a page.
    currentY = ensureRoom(
      doc,
      currentY,
      (heading.length - 1) * leading.section +
        space.titleToTable +
        tableStartNeed(
          doc,
          [spec.table.labelWidth.detail, tableWidth - spec.table.labelWidth.detail],
          { cells: rows[0], fontSize: font.body, pad: spec.table.pad.comparison },
        ),
      spec,
    )
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(font.section)
    doc.setTextColor(...colors.text)
    doc.text(heading, marginX, currentY)

    autoTable(doc, {
      ...tableBase(spec),
      startY: currentY + (heading.length - 1) * leading.section + space.titleToTable,
      body: rows,
      bodyStyles: { fontSize: font.body, textColor: colors.text, cellPadding: spec.table.pad.comparison },
      columnStyles: {
        0: { cellWidth: spec.table.labelWidth.detail, fontStyle: 'bold', textColor: colors.textLight },
        1: { cellWidth: 'auto', halign: 'right' },
      },
    })

    currentY = doc.lastAutoTable.finalY + space.entry
  }

  drawTraceAppendix(doc, autoTable, [a, b], named, t, language, locale, spec)

  if (!(await drawWatermarksAndFooter(doc, watermarkData, watermarkFallbacks, t, spec, footerItems))) {
    return null
  }

  const appName = __APP_NAME__ ? sanitizeForFilename(__APP_NAME__) : t('pdf.filenameFallback')
  const now = new Date()
  const pdfDateStr = [
    String(now.getDate()).padStart(2, '0'),
    String(now.getMonth() + 1).padStart(2, '0'),
    now.getFullYear(),
  ].join('-')

  // Sanitizing can empty a name made only of symbols, so filter after it, not before.
  const customParts = [clientData.clientName, clientData.farmName]
    .map((part) => sanitizeForFilename(part ?? ''))
    .filter(Boolean)

  const subjects = [a.cultivarName, b.cultivarName]
    .map((name) => sanitizeForFilename(name))
    .filter(Boolean)
    .join('-x-')

  const filename = [
    appName,
    t('comparison.pdfFilenameTag'),
    customParts.length > 0 ? customParts.join('_') : subjects,
    pdfDateStr,
  ]
    .filter(Boolean)
    .join('_')

  return {
    doc,
    filename: `${filename}.pdf`,
    shareTitle: t('pdf.shareTitle', { appName: __APP_NAME__ }),
    shareText: buildComparisonPdfMessage({ a, b, metrics, labels, t, language, locale, clientName: clientData.clientName }),
  }
}

// The derivation behind the figures above, on its own page so the argument stays
// first. Inputs are not repeated: calculationRows already prints them.
function drawTraceAppendix(
  doc: import('jspdf').jsPDF,
  autoTable: typeof import('jspdf-autotable').default,
  entries: ComparisonEntry[],
  named: (entry: ComparisonEntry) => string,
  t: (key: DictKey, params?: Record<string, string | number>) => string,
  language: Language,
  locale: string,
  spec: PdfLayoutSpec,
): void {
  const colors = PDF_COLORS
  const { marginX, font, leading, space } = spec
  doc.addPage()
  let y = spec.pageTopY

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(font.section)
  doc.setTextColor(...colors.text)
  doc.text(t('trace.title'), marginX, y)
  y += space.titleToText

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(font.body)
  const description = doc.splitTextToSize(t('trace.description'), spec.contentWidth)
  doc.text(description, marginX, y)
  y += description.length * leading.body + 4

  for (const entry of entries) {
    const trace = buildCalculationTrace(entry, locale, language)

    y = ensureRoom(doc, y, 40, spec)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(font.subsection)
    doc.setTextColor(...colors.text)
    const name = doc.splitTextToSize(named(entry), spec.contentWidth)
    doc.text(name, marginX, y)
    y += name.length * leading.subsection + 1

    // One table per step: a row is never split across pages, so the label, its
    // sentence and its arithmetic are kept together by ensureRoom alone.
    for (const step of trace.steps) {
      y = ensureRoom(doc, y, 34, spec)
      autoTable(doc, {
        ...tableBase(spec),
        startY: y,
        body: [
          [{ content: t(step.labelKey), colSpan: 2, styles: { fontStyle: 'bold', fontSize: font.body, textColor: colors.text } }],
          [{ content: t(step.helpKey), colSpan: 2, styles: { fontSize: font.note, textColor: colors.textLight } }],
          [
            { content: step.expression, styles: { textColor: colors.textLight } },
            { content: `= ${step.value}`, styles: { halign: 'right', fontStyle: 'bold', textColor: colors.text } },
          ],
        ],
        bodyStyles: { fontSize: font.traceExpression, cellPadding: spec.table.pad.trace },
        columnStyles: { 0: { cellWidth: 'auto' }, 1: { cellWidth: spec.table.traceValueWidth } },
      })
      y = doc.lastAutoTable.finalY + space.paragraph
    }
    y += space.afterTable
  }

  y = ensureRoom(doc, y, 16, spec)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(font.note)
  doc.setTextColor(...colors.textLight)
  const check = doc.splitTextToSize(t('trace.checkItYourself'), spec.contentWidth)
  y = ensureRoom(doc, y, check.length * leading.note + 4, spec)
  doc.text(check, marginX, y)
}

function calculationRows(
  entry: ComparisonEntry,
  t: (key: DictKey, params?: Record<string, string | number>) => string,
  language: Language,
  locale: string,
): string[][] {
  const { form, result } = entry
  return [
    [t('pdf.standard'), entry.standardName || t('calculator.standardOther')],
    [t('pdf.pms'), formatValue(result?.pms ? parseCalculatedNumber(result.pms) : form.customPMS || '-', locale, language, ' g')],
    [
      t('pdf.plantationMethod'),
      form.plantationMethod === 'throw' ? t('calculator.methodThrow') : t('calculator.methodInline'),
    ],
    ...(form.plantationMethod === 'inline'
      ? [[t('pdf.lineSpacing'), formatValue(form.plantationLineSpacing, locale, language, ' cm')]]
      : []),
    [t('pdf.purity'), formatPercentage(form.purityPoint, locale, language)],
    [t('pdf.viability'), formatPercentage(form.viability, locale, language)],
    [t('pdf.germination'), formatPercentage(form.germination, locale, language)],
    ...(form.quantityMode === 'target' ? [targetRow(form, t, language, locale)] : []),
    [t('pdf.weightPerHectare'), formatValue(form.weightPerHectare, locale, language, ' kg')],
    [t('pdf.pricePerKg'), formatCurrency(form.pricePerKg, language)],
  ]
}
