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
import type { FooterItem } from '@/features/footer/types';
import type { WatermarkData, WatermarkFallbacks } from './types';
import { PDF_COLORS, drawHeader, drawWatermarksAndFooter } from './chrome';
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
): Promise<BuiltPdf | null> {
  const t = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries[language], key), params)
  const locale = LOCALE_BY_LANGUAGE[language]

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const doc = new jsPDF({ compress: true })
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

  const { headerHeight, dateStr } = drawHeader(doc, `${labelA} × ${labelB}`, clientData, t, locale)

  let currentY = headerHeight + 10

  const winner =
    metrics.overallWinner === 'a' ? a : metrics.overallWinner === 'b' ? b : null

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...colors.accent)
  const verdictLines = doc.splitTextToSize(
    winner
      ? t('comparison.verdictWinner', { cultivar: named(winner) })
      : t('comparison.verdictTie'),
    182,
  )
  doc.text(verdictLines, 14, currentY)
  currentY += verdictLines.length * 6 + 4

  if (metrics.methodsDiffer) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...colors.textLight)
    doc.text(t('comparison.basisNote'), 14, currentY)
    currentY += 6
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text(t('comparison.indicatorsTitle'), 14, currentY)

  // The advantage rows restate two rows above them, exactly as on screen.
  const rows = metrics.indicators.filter(
    (indicator) => indicator.key !== 'pvsAdvantage' && indicator.key !== 'plantsAdvantage',
  )

  autoTable(doc, {
    startY: currentY + 3,
    head: [[
      t('comparison.indicatorsTitle'),
      // columnStyles reach only the body; a header must sit over its right-aligned numbers.
      { content: labelA, styles: { halign: 'right' } },
      { content: labelB, styles: { halign: 'right' } },
    ]],
    body: rows.map((indicator) => [
      t(INDICATOR_LABEL_KEY[indicator.key]),
      formatIndicator(indicator.key, indicator.a, language, locale, rowScale(indicator.a, indicator.b)),
      formatIndicator(indicator.key, indicator.b, language, locale, rowScale(indicator.a, indicator.b)),
    ]),
    theme: 'plain',
    headStyles: { fontSize: 8.5, textColor: colors.textLight, fontStyle: 'bold', cellPadding: 2.5 },
    bodyStyles: { fontSize: 9.5, textColor: colors.text, cellPadding: 2.8 },
    columnStyles: {
      0: { cellWidth: 82, fontStyle: 'bold', textColor: colors.textLight },
      1: { cellWidth: 'auto', halign: 'right' },
      2: { cellWidth: 'auto', halign: 'right' },
    },
    margin: { left: 14, right: 14 },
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

  currentY = doc.lastAutoTable.finalY + 5

  const breakEven = breakEvenPricePerKg(a, b, language)
  if (breakEven) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...colors.textLight)
    doc.text(
      t('comparison.breakEvenNote', {
        cultivar: named(breakEven.side === 'a' ? a : b),
        price: formatCurrency(breakEven.price, language),
      }),
      14,
      currentY,
    )
    currentY += 8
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

  currentY = ensureRoom(doc, currentY, 40)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text(t('comparison.reportTitle'), 14, currentY)
  currentY += 6

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(...colors.text)
  for (const paragraph of paragraphs) {
    const lines = doc.splitTextToSize(paragraph, 182)
    currentY = ensureRoom(doc, currentY, lines.length * 5 + 4)
    doc.text(lines, 14, currentY)
    currentY += lines.length * 5 + 3
  }

  currentY += 3

  for (const entry of [a, b]) {
    // Only the heading and a row or two need to fit: autoTable carries the
    // rest over itself, and demanding room for the whole table wastes a page.
    currentY = ensureRoom(doc, currentY, 24)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...colors.text)
    const label = labels[entry.id]
    doc.text(
      label.chip ? `${label.chip} · ${label.full}${label.detail ? ` · ${label.detail}` : ''}` : label.full,
      14,
      currentY,
    )

    autoTable(doc, {
      startY: currentY + 3,
      body: calculationRows(entry, t, language, locale),
      theme: 'plain',
      bodyStyles: { fontSize: 9.5, textColor: colors.text, cellPadding: 2.5 },
      columnStyles: {
        0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight },
        1: { cellWidth: 'auto', halign: 'right' },
      },
      alternateRowStyles: { fillColor: colors.neutral },
      margin: { left: 14, right: 14 },
    })

    currentY = doc.lastAutoTable.finalY + 8
  }

  drawTraceAppendix(doc, autoTable, [a, b], named, t, language, locale)

  if (!(await drawWatermarksAndFooter(doc, watermarkData, watermarkFallbacks, t, footerItems))) {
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
    shareText: t('comparison.pdfShareText', {
      a: a.cultivarName,
      b: b.cultivarName,
      date: dateStr,
      appName: __APP_NAME__,
    }),
  }
}

// jsPDF has no flow layout: a block written past the page edge is simply lost.
function ensureRoom(doc: import('jspdf').jsPDF, y: number, needed: number): number {
  const usableBottom = doc.internal.pageSize.height - 32
  if (y + needed <= usableBottom) return y
  doc.addPage()
  return 20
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
): void {
  const colors = PDF_COLORS
  doc.addPage()
  let y = 20

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text(t('trace.title'), 14, y)
  y += 6

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  const description = doc.splitTextToSize(t('trace.description'), 182)
  doc.text(description, 14, y)
  y += description.length * 5 + 4

  for (const entry of entries) {
    const trace = buildCalculationTrace(entry, locale, language)

    y = ensureRoom(doc, y, 40)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...colors.text)
    const name = doc.splitTextToSize(named(entry), 182)
    doc.text(name, 14, y)
    y += name.length * 5 + 1

    // One table per step: a row is never split across pages, so the label, its
    // sentence and its arithmetic are kept together by ensureRoom alone.
    for (const step of trace.steps) {
      y = ensureRoom(doc, y, 34)
      autoTable(doc, {
        startY: y,
        body: [
          [{ content: t(step.labelKey), colSpan: 2, styles: { fontStyle: 'bold', fontSize: 9.5, textColor: colors.text } }],
          [{ content: t(step.helpKey), colSpan: 2, styles: { fontSize: 8.5, textColor: colors.textLight } }],
          [
            { content: step.expression, styles: { textColor: colors.textLight } },
            { content: `= ${step.value}`, styles: { halign: 'right', fontStyle: 'bold', textColor: colors.text } },
          ],
        ],
        theme: 'plain',
        bodyStyles: { fontSize: 9, cellPadding: { top: 1, bottom: 1, left: 2, right: 2 } },
        columnStyles: { 0: { cellWidth: 'auto' }, 1: { cellWidth: 45 } },
        margin: { left: 14, right: 14, bottom: 32 },
      })
      y = doc.lastAutoTable.finalY + 3
    }
    y += 5
  }

  y = ensureRoom(doc, y, 16)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...colors.textLight)
  const check = doc.splitTextToSize(t('trace.checkItYourself'), 182)
  y = ensureRoom(doc, y, check.length * 4 + 4)
  doc.text(check, 14, y)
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
    [t('pdf.weightPerHectare'), formatValue(form.weightPerHectare, locale, language, ' kg')],
    [t('pdf.pricePerKg'), formatCurrency(form.pricePerKg, language)],
  ]
}
