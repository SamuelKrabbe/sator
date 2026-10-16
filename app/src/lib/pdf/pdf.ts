import { formatValue, formatPercentage, formatCountValue, formatCurrency, formatMass } from '@/utils/formatting';
import { parseCalculatedNumber } from '@/utils/numbers';
import { dictionaries, lookup, interpolate, LOCALE_BY_LANGUAGE, type Language, type DictKey } from '@/i18n';
import { shareOrDownloadFile, sanitizeForFilename } from '@/lib/share';
import type {
  AreaResult,
  ClientData,
  FormState,
  Result
} from '@/features/calculator';
import type { FooterCredit } from '@/features/credits/types';
import type { StandardWithPms } from '@/features/standards';
import type { WatermarkData, WatermarkFallbacks } from './types';
import { PDF_COLORS, drawHeader, drawWatermarksAndFooter } from './chrome';

declare const __APP_NAME__: string

export interface BuiltPdf {
  doc: import('jspdf').jsPDF
  filename: string
  shareTitle: string
  shareText: string
}

// Basso stands in for any logo that fails to load (the commercial manager's call),
// never for a BRS licence holder's.
// Full-size sources on purpose: the watermark is stamped far larger than the
// 160px footer asset, which upsampled into a blur. It is resampled before it is
// embedded, so the bigger file never reaches the PDF.
export const BUNDLED_FALLBACK_LOGO = '/logos/basso/basso.png'
export const BUNDLED_WATERMARK_FALLBACKS: WatermarkFallbacks = {
  partnerLogo: BUNDLED_FALLBACK_LOGO,
  partnerBrandLogo: BUNDLED_FALLBACK_LOGO,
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
  footerCredits?: FooterCredit[],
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

  // Measured on the Mombaça report: 1.6MB of uncompressed streams against 110KB.
  // These are shared over WhatsApp from a phone on rural mobile data.
  const doc = new jsPDF({ compress: true })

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
          formatValue(result.pms ? parseCalculatedNumber(result.pms) : form.customPMS || '-', locale, language, ' g')
      ],
      [t('pdf.plantationMethod'), form.plantationMethod === 'throw' ? t('calculator.methodThrow') : t('calculator.methodInline')],
      ...(form.plantationMethod === 'inline'
        ? [[t('pdf.lineSpacing'), formatValue(form.plantationLineSpacing, locale, language, ' cm')]]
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
      [t('pdf.purity'), formatPercentage(form.purityPoint, locale, language)],
      [t('pdf.viability'), formatPercentage(form.viability, locale, language)],
      [t('pdf.germination'), formatPercentage(form.germination, locale, language)],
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
      [t('pdf.weightPerHectare'), formatValue(form.weightPerHectare, locale, language, ' kg')],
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
        [t('pdf.area'), formatValue(areaResult.areaHa, locale, language, ' ha')],
        [t('pdf.totalSeeds'), `${formatMass(areaResult.totalSeeds, locale)} kg`],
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

  if (!(await drawWatermarksAndFooter(doc, watermarkData, watermarkFallbacks, t, footerCredits))) {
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
  return shareOrDownloadFile({
    blob: doc.output('blob'),
    filename,
    mimeType: 'application/pdf',
    shareTitle,
    shareText,
  })
}
