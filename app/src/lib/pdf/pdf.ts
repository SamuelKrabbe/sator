import { formatValue, formatPercentage, formatCurrency, toDisplayFormat } from '@/utils/formatting';
import { dictionaries, lookup, interpolate, LOCALE_BY_LANGUAGE, type Language, type DictKey } from '@/i18n';
import { shareOrDownloadFile, sanitizeForFilename } from '@/lib/share';
import type {
  AreaResult,
  ClientData,
  FormState,
  Result
} from '@/features/calculator';
import type { StandardWithPms } from '@/features/standards';
import type { WatermarkData, WatermarkFallbacks } from './types';
import { PDF_COLORS, drawHeader, drawWatermarksAndFooter } from './chrome';

declare const __APP_NAME__: string
declare const __APP_VERSION__: string

export interface BuiltPdf {
  doc: import('jspdf').jsPDF
  filename: string
  shareTitle: string
  shareText: string
}

// Bundled static logos used when a presigned partner/brand logo URL fails to
// load. Only appropriate when an approximate watermark is harmless — see
// WatermarkFallbacks docs for the BRS case where it is not.
export const BUNDLED_WATERMARK_FALLBACKS: WatermarkFallbacks = {
  partnerLogo: '/logos/mhm/mhm_160.png',
  partnerBrandLogo: '/logos/basso/basso_160.png',
}

// Standard names are admin-entered data, not translation keys — return them
// verbatim and never pass them through `t`.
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

  const doc = new jsPDF()

  const colors = PDF_COLORS

  const headlineText = `${form.cultivarName || '-'} — ${standardLabel(form, standards, t)}`
  const { headerHeight, dateStr, now } = drawHeader(doc, headlineText, clientData, t, locale)

  let currentY = headerHeight + 10

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text(t('pdf.cultivarDataTitle'), 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    body: [
      [t('pdf.cultivarName'), form.cultivarName || '-'],
      [t('pdf.standard'), standardLabel(form, standards, t)],
      [
          t('pdf.pms'),
          formatValue(result.pms || form.customPMS || '-', locale, ' g')
      ],
      [t('pdf.plantationMethod'), form.plantationMethod === 'throw' ? t('calculator.methodThrow') : t('calculator.methodInline')],
      ...(form.plantationMethod === 'inline'
        ? [[t('pdf.lineSpacing'), formatValue(form.plantationLineSpacing, locale, ' cm')]]
        : []),
    ],
    theme: 'plain',
    bodyStyles: {
      fontSize: 9.5, 
      textColor: colors.text, 
      cellPadding: 2.8 
    },
    columnStyles: { 
      0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 
      1: { cellWidth: 'auto', halign: 'right' }
    },
    alternateRowStyles: { fillColor: colors.neutral },
    margin: { left: 14, right: 14 },
  })

  currentY = doc.lastAutoTable.finalY + 6
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text(t('pdf.seedQualityTitle'), 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    body: [
      [t('pdf.purity'), formatPercentage(form.purityPoint, locale)],
      [t('pdf.viability'), formatPercentage(form.viability, locale)],
      [t('pdf.germination'), formatPercentage(form.germination, locale)],
    ],
    theme: 'plain',
    bodyStyles: {
      fontSize: 9.5, 
      textColor: colors.text, 
      cellPadding: 2.8 
    },
    columnStyles: { 
      0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 
      1: { cellWidth: 'auto', halign: 'right' } 
    },
    alternateRowStyles: { fillColor: colors.neutral },
    margin: { left: 14, right: 14 },
  })

  currentY = doc.lastAutoTable.finalY + 6
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text(t('pdf.economicInfoTitle'), 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    body: [
      [t('pdf.weightPerHectare'), formatValue(form.weightPerHectare, locale, ' kg')],
      [t('pdf.pricePerKg'), formatCurrency(form.pricePerKg, language)],
    ],
    theme: 'plain',
    bodyStyles: { 
      fontSize: 9.5, 
      textColor: colors.text, 
      cellPadding: 2.8 
    },
    columnStyles: { 
      0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 
      1: { cellWidth: 'auto', halign: 'right' } 
    },
    alternateRowStyles: { fillColor: colors.neutral },
    margin: { left: 14, right: 14 },
  })

  currentY = doc.lastAutoTable.finalY + 8
  doc.setFillColor(...colors.primary)
  doc.rect(14, currentY - 5, 182, 9, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text(t('pdf.calculatedResultsTitle'), 18, currentY + 1)

  autoTable(doc, {
    startY: currentY + 4,
    body: [
      ...(form.plantationMethod === 'throw'
        ? [
          [t('pdf.pureViableSeedsPerM2'), toDisplayFormat(result.pureAndViableSeedsPerM2, locale, 0, 1)],
          [t('pdf.establishedPlantsPerM2'), toDisplayFormat(result.establishedPlantsPerM2, locale, 0, 1)],
        ]
        : [[
            t('pdf.pureViableSeedsPerLinearM'),
            toDisplayFormat(result.pureAndViableSeedsPerLinearM, locale, 0, 1)
          ],
          [
            t('pdf.establishedPlantsPerLinearM'),
            toDisplayFormat(result.establishedPlantsPerLinearM, locale, 0, 1)
          ]]),
      [t('pdf.investmentPerHectare'), formatCurrency(result.investmentPerHectare, language)],
    ],
    theme: 'plain',
    bodyStyles: { 
      fontSize: 10.5,
      textColor: colors.text, 
      cellPadding: 3.5
    },
    columnStyles: { 
      0: { cellWidth: 120, fontStyle: 'bold', textColor: colors.text }, 
      1: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold', textColor: colors.text } 
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === data.table.body.length - 1) {
        data.cell.styles.fillColor = colors.primary;
        data.cell.styles.textColor = [20, 80, 40];
        data.cell.styles.fontStyle = 'bold';
      }
    },
    alternateRowStyles: { fillColor: colors.neutral },
    margin: { left: 14, right: 14 },
  })

  if (areaResult) {
    currentY = doc.lastAutoTable.finalY + 8
    doc.setFillColor(...colors.primary)
    doc.rect(14, currentY - 5, 182, 9, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...colors.text)
    doc.text(t('pdf.areaResultsTitle'), 18, currentY + 1)

    autoTable(doc, {
      startY: currentY + 4,
      body: [
        [t('pdf.area'), formatValue(areaResult.areaHa.toString(), locale, ' ha')],
        [t('pdf.totalSeeds'), formatValue(areaResult.totalSeeds.toString(), locale, ' kg')],
        [t('pdf.totalInvestment'), formatCurrency(areaResult.totalInvestment, language)],
      ],
      theme: 'plain',
      bodyStyles: { 
        fontSize: 9.5, 
        textColor: colors.text, 
        cellPadding: 3
      },
      columnStyles: { 
        0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 
        1: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold', textColor: colors.text } 
      },
      alternateRowStyles: { fillColor: colors.neutral },
      margin: { left: 14, right: 14 },
    })
  }

  if (!(await drawWatermarksAndFooter(doc, watermarkData, watermarkFallbacks, t))) {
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
    shareText: t('pdf.shareText', {
      cultivar: form.cultivarName || t('pdf.cultivarFallback'),
      date: dateStr,
      appName: __APP_NAME__,
    }),
  }
}

export async function shareOrDownloadPdf({ doc, filename, shareTitle, shareText }: BuiltPdf) {
  await shareOrDownloadFile({
    blob: doc.output('blob'),
    filename,
    mimeType: 'application/pdf',
    shareTitle,
    shareText,
  })
}
