import { Cloudinary } from '@cloudinary/url-gen'
import { scale } from '@cloudinary/url-gen/actions/resize'
import { format } from '@cloudinary/url-gen/actions/delivery'
import { png } from '@cloudinary/url-gen/qualifiers/format'
import { formatValue, formatPercentage, formatCurrency } from '@/utils/formatting';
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

declare const __APP_NAME__: string
declare const __APP_VERSION__: string

const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const cld = new Cloudinary({ cloud: { cloudName: CLOUDINARY_CLOUD_NAME } })

function cloudinarySvgToPngUrl(svgUrl: string, width = 1600): string {
  const match = svgUrl.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.\w+)?$/)
  if (!match) return svgUrl
  const publicId = match[1]
  return cld
    .image(publicId)
    .delivery(format(png()))
    .resize(scale().width(width))
    .toURL()
}

async function fetchImageAsDataUrl(path: string): Promise<string> {
  const res = await fetch(path)
  if (!res.ok) {
    throw new Error(`Failed to fetch image (${res.status}): ${path}`)
  }
  const blob = await res.blob()
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(blob)
  })
}

async function loadImage(url: string, width = 1600): Promise<string> {
  const isSvg = url.endsWith('.svg')
  const finalUrl = isSvg ? cloudinarySvgToPngUrl(url, width) : url
  return fetchImageAsDataUrl(finalUrl)
}

async function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = reject
    img.src = dataUrl
  })
}

// Bakes opacity into the pixel alpha channel instead of using jsPDF's
// ExtGState opacity (doc.GState/setGState). Some lightweight PDF renderers —
// notably WhatsApp's own attachment-preview thumbnailer — don't honor the
// PDF transparency-group opacity and paint the image as an opaque, glitchy
// block, even though full viewers (Chrome, Adobe Reader) render it correctly.
// A PNG alpha channel (image soft mask) is a far more universally supported
// PDF feature, so this sidesteps the compatibility bug entirely.
async function loadImageWithOpacity(
  dataUrl: string,
  opacity: number
): Promise<{ dataUrl: string; width: number; height: number }> {
  const { width, height } = await getImageDimensions(dataUrl)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return { dataUrl, width, height }
  }

  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = reject
    img.src = dataUrl
  })

  ctx.globalAlpha = opacity
  ctx.drawImage(img, 0, 0, width, height)

  return { dataUrl: canvas.toDataURL('image/png'), width, height }
}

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

  const colors = {
    primary: [198, 232, 208] as [number, number, number],
    primaryDark: [156, 203, 171] as [number, number, number],
    accent: [47, 107, 74] as [number, number, number],
    neutral: [248, 249, 250] as [number, number, number],
    neutralMedium: [233, 236, 239] as [number, number, number],
    text: [52, 58, 64] as [number, number, number],
    textLight: [108, 117, 125] as [number, number, number],
    white: [255, 255, 255] as [number, number, number]
  }

  const pageWidth = doc.internal.pageSize.width
  const pageHeight = doc.internal.pageSize.height
  const marginX = 14

  const headlineText = `${form.cultivarName || '-'} — ${standardLabel(form, standards, t)}`

  const hasClientBox = Boolean(clientData.clientName || clientData.farmName)
  const boxWidth = 68
  const boxGap = 10
  const headlineMaxWidth = hasClientBox
    ? pageWidth - marginX - boxWidth - boxGap - marginX
    : pageWidth - marginX * 2

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  const headlineLines = doc.splitTextToSize(headlineText, headlineMaxWidth)
  const headlineLineHeight = 8.5

  const eyebrowY = 16
  const headlineStartY = 27
  const dateY = headlineStartY + (headlineLines.length - 1) * headlineLineHeight + 9
  const headerHeight = Math.max(50, dateY + 6)

  doc.setFillColor(...colors.primary)
  doc.rect(0, 0, pageWidth, headerHeight, 'F')

  doc.setFillColor(...colors.primaryDark)
  doc.rect(0, 0, pageWidth, 2.5, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...colors.accent)
  doc.text(t('pdf.title'), marginX, eyebrowY, { charSpace: 0.5 })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...colors.text)
  doc.text(headlineLines, marginX, headlineStartY)

  if (hasClientBox) {
    const boxX = pageWidth - marginX - boxWidth
    const boxY = 10
    const boxPad = 4
    const boxInnerWidth = boxWidth - boxPad * 2
    const boxHeight = headerHeight - boxY - 8

    doc.setFillColor(...colors.white)
    doc.setDrawColor(...colors.primaryDark)
    doc.setLineWidth(0.4)
    doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 2, 2, 'FD')

    let infoY = boxY + 6.5

    if (clientData.clientName) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      doc.setTextColor(...colors.textLight)
      doc.text(t('pdf.client'), boxX + boxPad, infoY, { charSpace: 0.3 })

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9.5)
      doc.setTextColor(...colors.text)
      const clientLines = doc.splitTextToSize(clientData.clientName, boxInnerWidth)
      doc.text(clientLines, boxX + boxPad, infoY + 4.5)
      infoY += 4.5 + (clientLines.length * 4) + 3.5
    }

    if (clientData.farmName) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      doc.setTextColor(...colors.textLight)
      doc.text(t('pdf.farm'), boxX + boxPad, infoY, { charSpace: 0.3 })

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9.5)
      doc.setTextColor(...colors.text)
      const farmLines = doc.splitTextToSize(clientData.farmName, boxInnerWidth)
      doc.text(farmLines, boxX + boxPad, infoY + 4.5)
    }
  }

  doc.setDrawColor(...colors.primaryDark)
  doc.setLineWidth(0.3)
  doc.line(marginX, dateY - 4, hasClientBox ? pageWidth - marginX - boxWidth - boxGap : pageWidth - marginX, dateY - 4)

  doc.setTextColor(...colors.textLight)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  const now = new Date()
  const dateStr = now.toLocaleDateString(
    locale,
    { day: '2-digit', month: 'long', year: 'numeric' }
  )
  const timeStr = now.toLocaleTimeString(
    locale,
    { hour: '2-digit', minute: '2-digit' }
  )
  doc.text(t('pdf.issuedAt', { date: dateStr, time: timeStr }), marginX, dateY)

  let currentY = headerHeight + 10

  // Cultivation Info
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

  // Seed Quality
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

  // Economic Info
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

  // Results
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
          [t('pdf.pureViableSeedsPerM2'), formatValue(result.pureAndViableSeedsPerM2, locale)],
          [t('pdf.establishedPlantsPerM2'), formatValue(result.establishedPlantsPerM2, locale)],
        ]
        : [[
            t('pdf.pureViableSeedsPerLinearM'),
            formatValue(result.pureAndViableSeedsPerLinearM, locale)
          ],
          [
            t('pdf.establishedPlantsPerLinearM'),
            formatValue(result.establishedPlantsPerLinearM, locale)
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

  // Area-specific results (optional)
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

  // Watermark
  type WatermarkConfig = {
    url: string | null
    // null means no substitute brand is acceptable here (BRS reports) —
    // a failed load must abort the whole document, not stamp the wrong logo.
    fallback: string | null
  }

  const WATERMARK_TARGET_HEIGHT = 28
  const WATERMARK_MAX_WIDTH = 90
  const WATERMARK_SPACING = 20
  const WATERMARK_OPACITY = 0.07

  const watermarks: WatermarkConfig[] = [
    { url: watermarkData.partnerLogoUrl || null, fallback: watermarkFallbacks.partnerLogo },
    { url: watermarkData.partnerBrandLogoUrl || null, fallback: watermarkFallbacks.partnerBrandLogo },
  ]

  const totalWatermarkH = (
    watermarks.length * WATERMARK_TARGET_HEIGHT + (watermarks.length - 1) * WATERMARK_SPACING
  )
  let watermarkY = (pageHeight - totalWatermarkH) / 2

  for (const wm of watermarks) {
    let data: string
    try {
      if (wm.url) {
        data = await loadImage(wm.url, 1600)
      } else if (wm.fallback) {
        data = await fetchImageAsDataUrl(wm.fallback)
      } else {
        throw new Error('No watermark URL and no fallback permitted')
      }
    } catch (e) {
      if (wm.fallback === null) {
        console.warn('Could not load watermark logo and no substitute brand is permitted for this report:', e)
        return null
      }
      // Partner/brand logo failed (expired presigned URL, offline, CORS, ...) —
      // fall back to the bundled static logo instead of dropping the watermark.
      console.warn(`Could not load watermark logo, falling back to ${wm.fallback}:`, e)
      try {
        data = await fetchImageAsDataUrl(wm.fallback)
      } catch (fallbackError) {
        console.warn(`Could not load fallback watermark (${wm.fallback}):`, fallbackError)
        continue
      }
    }

    try {
      const { dataUrl: faded, width: naturalW, height: naturalH } =
        await loadImageWithOpacity(data, WATERMARK_OPACITY)
      const renderH = WATERMARK_TARGET_HEIGHT
      const renderW = Math.min((naturalW / naturalH) * renderH, WATERMARK_MAX_WIDTH)

      doc.addImage(faded, 'PNG', (pageWidth - renderW) / 2, watermarkY, renderW, renderH)

      watermarkY += renderH + WATERMARK_SPACING
    } catch (e) {
      console.warn(`Could not render watermark (${wm.fallback}):`, e)
    }
  }

  // Footer
  const footerY = pageHeight - 15

  doc.setDrawColor(...colors.primaryDark)
  doc.setLineWidth(0.4)
  doc.line(14, footerY - 5, 196, footerY - 5)

  doc.setFillColor(...colors.neutral)
  doc.rect(0, footerY - 4, 210, 22, 'F')

  const logoH = 10
  const logoY = footerY - 1
  const gap = 7
  const mhmW = 28.5
  const bassoW = 24
  const totalW = mhmW + gap + bassoW
  const startX = (210 - totalW) / 2

  try {
    const mhmData = await fetchImageAsDataUrl('/logos/mhm/mhm_160.png')
    doc.addImage(mhmData, 'PNG', startX, logoY, mhmW, logoH)
  } catch (e) {
    console.warn('Could not load MHM logo:', e)
  }

  try {
    const bassoData = await fetchImageAsDataUrl('/logos/basso/basso_160.png')
    doc.addImage(bassoData, 'PNG', startX + mhmW + gap, logoY, bassoW, logoH)
  } catch (e) {
    console.warn('Could not load Basso logo:', e)
  }

  doc.setFontSize(7)
  doc.setTextColor(...colors.textLight)
  doc.setFont('helvetica', 'normal')
  doc.text(
    t('pdf.footer', { appName: __APP_NAME__, version: __APP_VERSION__ }),
    105,
    footerY + 13,
    { align: 'center' }
  )

  // Filename Generation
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
