import { formatValue, formatPercentage, formatCountValue, formatCurrency, formatMass } from '@/utils/formatting';
import { parseCalculatedNumber } from '@/utils/numbers';
import { dictionaries, lookup, interpolate, LOCALE_BY_LANGUAGE, type Language, type DictKey } from '@/i18n';
import { downloadFile, shareOrDownloadFile, sanitizeForFilename, type ShareOutcome } from '@/lib/share';
import { buildResultPdfMessage } from '@/features/calculator/utils/shareText';
import type {
  AreaResult,
  ClientData,
  FormState,
  Result
} from '@/features/calculator';
import type { FooterItem } from '@/features/footer/types';
import type { StandardWithPms } from '@/features/standards';
import type { CultivarDetailsResponse } from '@/features/cultivars';
import { glanceRows, sourceLine } from '@/features/cultivars/components/detailsDisplay';
import type { WatermarkData, WatermarkFallbacks } from './types';
import { PDF_COLORS, drawHeader, drawWatermarksAndFooter } from './chrome';
import { DEFAULT_PDF_LAYOUT, ensureRoom, pdfLayoutSpec, withClientNotice, type PdfLayout } from './layout';
import { tableBase, tableStartNeed, targetRow } from './tables';

declare const __APP_NAME__: string

export interface BuiltPdf {
  doc: import('jspdf').jsPDF
  filename: string
  shareTitle: string
  shareText: string
}

// A Basso substitui um logo que não carrega, nunca o de um licenciado BRS. Tamanho cheio:
// a marca d'água é carimbada maior que o asset do rodapé, e reamostrada de qualquer forma.
export const BUNDLED_FALLBACK_LOGO = '/logos/basso/basso.png'
export const BUNDLED_WATERMARK_FALLBACKS: WatermarkFallbacks = {
  partnerLogo: BUNDLED_FALLBACK_LOGO,
  partnerBrandLogo: BUNDLED_FALLBACK_LOGO,
}

// Nomes de padrão são dados digitados no admin, não chaves de tradução: devolva-os
// como estão e nunca os passe por `t`.
export function standardLabel(
  form: FormState,
  standards: StandardWithPms[],
  t: (key: DictKey, params?: Record<string, string | number>) => string
): string {
  if (form.cultivarStandard === 'other') return t('calculator.standardOther')
  return standards.find(s => s.id === form.cultivarStandard)?.name ?? '-'
}

export async function buildPdfDocument(
  result: Result | null,
  form: FormState,
  clientData: ClientData,
  watermarkData: WatermarkData,
  watermarkFallbacks: WatermarkFallbacks,
  language: Language,
  standards: StandardWithPms[],
  areaResult?: AreaResult,
  footerItems?: FooterItem[],
  layout: PdfLayout = DEFAULT_PDF_LAYOUT,
  cultivarDetails: CultivarDetailsResponse | null = null,
): Promise<BuiltPdf | null> {
  const t = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries[language], key), params)
  const locale = LOCALE_BY_LANGUAGE[language]

  if (!result) {
    alert(t('calculator.calculateBeforePdfToast'))
    return null
  }

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const spec = withClientNotice(
    pdfLayoutSpec(layout),
    Boolean(clientData.clientName.trim() || clientData.farmName.trim()),
  )
  const { marginX, font, leading, space } = spec

  // Medido no relatório de Mombaça: 1,6MB de streams sem compressão contra 110KB.
  // Estes circulam por WhatsApp a partir de um celular em dados móveis rurais.
  const doc = new jsPDF({ compress: true, format: spec.format })
  doc.setLineHeightFactor(spec.lineHeightFactor)

  const colors = PDF_COLORS

  const headlineText = `${form.cultivarName || '-'} — ${standardLabel(form, standards, t)}`
  const { headerHeight, now } = drawHeader(doc, headlineText, clientData, t, locale, spec)

  let currentY = headerHeight + space.afterHeader

  // Título mais a primeira linha da tabela abaixo; o resto da tabela continua sozinho.
  const roomFor = (firstRow: string[], fontSize: number, pad: typeof spec.table.pad.detail, labelWidth: number) =>
    space.titleToTable +
    tableStartNeed(doc, [labelWidth, spec.pageWidth - 2 * spec.table.margin - labelWidth], { cells: firstRow, fontSize, pad })

  const sectionTitle = (title: string, room: number) => {
    currentY = ensureRoom(doc, currentY, room, spec)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(font.section)
    doc.setTextColor(...colors.text)
    doc.text(title, marginX, currentY)
  }

  const sectionBand = (title: string, room: number) => {
    currentY = ensureRoom(doc, currentY, room, spec)
    doc.setFillColor(...colors.primary)
    doc.rect(marginX, currentY - 5, spec.contentWidth, 9, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(font.section)
    doc.setTextColor(...colors.text)
    doc.text(title, marginX + 4, currentY + 1)
  }

  const detailTable = (body: string[][], pad: typeof spec.table.pad.detail, valueStyle: Record<string, unknown> = {}) => {
    autoTable(doc, {
      ...tableBase(spec),
      startY: currentY + space.titleToTable,
      body,
      bodyStyles: { fontSize: font.body, textColor: colors.text, cellPadding: pad },
      columnStyles: {
        0: { cellWidth: spec.table.labelWidth.detail, fontStyle: 'bold', textColor: colors.textLight },
        1: { cellWidth: 'auto', halign: 'right', ...valueStyle },
      },
    })
    currentY = doc.lastAutoTable.finalY + space.section
  }

  const detailSection = (
    title: string,
    body: string[][],
    pad: typeof spec.table.pad.detail,
    valueStyle: Record<string, unknown> = {},
    band = false,
  ) => {
    const room = roomFor(body[0], font.body, pad, spec.table.labelWidth.detail)
    if (band) sectionBand(title, room)
    else sectionTitle(title, room)
    detailTable(body, pad, valueStyle)
  }

  detailSection(
    t('pdf.cultivarDataTitle'),
    [
      [t('pdf.cultivarName'), form.cultivarName || '-'],
      [t('pdf.standard'), standardLabel(form, standards, t)],
      [
        t('pdf.pms'),
        formatValue(result.pms ? parseCalculatedNumber(result.pms) : form.customPMS || '-', locale, language, ' g'),
      ],
      [t('pdf.plantationMethod'), form.plantationMethod === 'throw' ? t('calculator.methodThrow') : t('calculator.methodInline')],
      ...(form.plantationMethod === 'inline'
        ? [[t('pdf.lineSpacing'), formatValue(form.plantationLineSpacing, locale, language, ' cm')]]
        : []),
    ],
    spec.table.pad.detail,
  )

  // As mesmas linhas da comparação, para o cliente ler uma cultivar do mesmo jeito em todo lugar.
  const profileRows = glanceRows(cultivarDetails, locale, t).filter((row) => row.value != null)
  if (profileRows.length) {
    detailSection(t('pdf.cultivarProfileTitle'), profileRows.map((row) => [row.label, row.value ?? '']), spec.table.pad.detail)
    const source = cultivarDetails && sourceLine(cultivarDetails, locale, t)
    if (source) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(font.note)
      doc.setTextColor(...colors.textLight)
      const lines = doc.splitTextToSize(source, spec.contentWidth)
      currentY = ensureRoom(doc, doc.lastAutoTable.finalY + space.afterTable, lines.length * leading.note, spec)
      doc.text(lines, marginX, currentY)
      currentY += lines.length * leading.note + space.section
    }
  }

  detailSection(
    t('pdf.seedQualityTitle'),
    [
      [t('pdf.purity'), formatPercentage(form.purityPoint, locale, language)],
      [t('pdf.viability'), formatPercentage(form.viability, locale, language)],
      [t('pdf.germination'), formatPercentage(form.germination, locale, language)],
    ],
    spec.table.pad.detail,
  )

  detailSection(
    t('pdf.economicInfoTitle'),
    [
      ...(form.quantityMode === 'target' ? [targetRow(form, t, language, locale)] : []),
      [t('pdf.weightPerHectare'), formatValue(form.weightPerHectare, locale, language, ' kg')],
      [t('pdf.pricePerKg'), formatCurrency(form.pricePerKg, language)],
    ],
    spec.table.pad.detail,
  )

  currentY += space.band - space.section
  const resultRows: string[][] = [
    ...(form.plantationMethod === 'throw'
      ? [
        [t('pdf.pureViableSeedsPerM2'), formatCountValue(parseCalculatedNumber(result.pureAndViableSeedsPerM2), locale)],
        [t('pdf.establishedPlantsPerM2'), formatCountValue(parseCalculatedNumber(result.establishedPlantsPerM2), locale)],
      ]
      : [[
          t('pdf.pureViableSeedsPerLinearM'),
          formatCountValue(parseCalculatedNumber(result.pureAndViableSeedsPerLinearM), locale)
        ],
        [
          t('pdf.establishedPlantsPerLinearM'),
          formatCountValue(parseCalculatedNumber(result.establishedPlantsPerLinearM), locale)
        ]]),
    [t('pdf.investmentPerHectare'), formatCurrency(parseCalculatedNumber(result.investmentPerHectare), language)],
  ]

  sectionBand(
    t('pdf.calculatedResultsTitle'),
    roomFor(resultRows[0], font.result, spec.table.pad.result, spec.table.labelWidth.result),
  )

  autoTable(doc, {
    ...tableBase(spec),
    startY: currentY + 4,
    body: resultRows,
    bodyStyles: {
      fontSize: font.result,
      textColor: colors.text,
      cellPadding: spec.table.pad.result,
    },
    columnStyles: {
      0: { cellWidth: spec.table.labelWidth.result, fontStyle: 'bold', textColor: colors.text },
      1: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold', textColor: colors.text }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === data.table.body.length - 1) {
        data.cell.styles.fillColor = colors.primary;
        data.cell.styles.textColor = [20, 80, 40];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  })
  currentY = doc.lastAutoTable.finalY + space.band

  if (areaResult) {
    detailSection(
      t('pdf.areaResultsTitle'),
      [
        [t('pdf.area'), formatValue(areaResult.areaHa, locale, language, ' ha')],
        [t('pdf.totalSeeds'), `${formatMass(areaResult.totalSeeds, locale)} kg`],
        [t('pdf.totalInvestment'), formatCurrency(areaResult.totalInvestment, language)],
      ],
      spec.table.pad.area,
      { fontStyle: 'bold', textColor: colors.text },
      true,
    )
  }

  if (!(await drawWatermarksAndFooter(doc, watermarkData, watermarkFallbacks, t, spec, footerItems))) {
    return null
  }

  const appName = __APP_NAME__ ? sanitizeForFilename(__APP_NAME__) : t('pdf.filenameFallback')

  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const pdfDateStr = `${day}-${month}-${year}`

  const { clientName, farmName } = clientData

  const cleanClient = clientName ? sanitizeForFilename(clientName) : null
  const cleanFarm = farmName ? sanitizeForFilename(farmName) : null

  const cleanCultivar = sanitizeForFilename(form.cultivarName || t('pdf.cultivarFilenameFallback'))
  const cleanMethod = form.plantationMethod === 'throw' ? t('pdf.methodThrowFilename') : t('pdf.methodInlineFilename')

  const customParts = [cleanClient, cleanFarm].filter(Boolean)

  let filename: string

  if (customParts.length > 0) {
    filename = `${appName}_${customParts.join('_')}_${pdfDateStr}.pdf`
  } else {
    filename = `${appName}_${cleanCultivar}_${cleanMethod}_${pdfDateStr}.pdf`
  }

  return {
    doc,
    filename,
    shareTitle: t('pdf.shareTitle', { appName: __APP_NAME__ }),
    shareText: buildResultPdfMessage({
      form,
      result,
      standardName: standardLabel(form, standards, t),
      areaHa: areaResult ? areaResult.areaHa : null,
      t,
      language,
      locale,
      clientName,
    }),
  }
}

const COPY_TIMEOUT_MS = 1000

// O WhatsApp no Android descarta a legenda de um documento compartilhado, então a mensagem
// também vai para a área de transferência. Com limite: uma escrita que nunca resolve não pode travar o share.
export async function copyShareMessage(text: string): Promise<boolean> {
  if (!navigator.clipboard?.writeText) return false
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      navigator.clipboard.writeText(text),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('clipboard write timed out')), COPY_TIMEOUT_MS)
      }),
    ])
    return true
  } catch (error) {
    console.warn('Falha ao copiar a mensagem do PDF:', error)
    return false
  } finally {
    clearTimeout(timer)
  }
}

// Copiado antes: a escrita precisa da página com foco, que o share sheet tira.
export async function shareOrDownloadPdf({ doc, filename, shareTitle, shareText }: BuiltPdf): Promise<{ outcome: ShareOutcome; messageCopied: boolean }> {
  const messageCopied = await copyShareMessage(shareText)
  const outcome = await shareOrDownloadFile({
    blob: doc.output('blob'),
    filename,
    mimeType: 'application/pdf',
    shareTitle,
    shareText,
  })
  return { outcome, messageCopied }
}

export async function downloadPdfWithMessage({ doc, filename, shareText }: BuiltPdf): Promise<{ messageCopied: boolean }> {
  const messageCopied = await copyShareMessage(shareText)
  downloadFile(doc.output('blob'), filename)
  return { messageCopied }
}
