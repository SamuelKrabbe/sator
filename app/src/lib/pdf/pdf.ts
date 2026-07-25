import { Cloudinary } from '@cloudinary/url-gen'
import { scale } from '@cloudinary/url-gen/actions/resize'
import { format } from '@cloudinary/url-gen/actions/delivery'
import { png } from '@cloudinary/url-gen/qualifiers/format'
import { formatValue, formatPercentage, formatCurrency } from '@/utils/formatting';
import { dictionaries, lookup, interpolate, LOCALE_BY_LANGUAGE, type Language, type DictKey } from '@/i18n';
import type {
  AreaResult,
  ClientData,
  FormState,
  Result,
  WatermarkData
} from '@/features/calculator';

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

export async function generateAndDownloadPDF(
  result: Result | null,
  form: FormState,
  clientData: ClientData,
  watermarkData: WatermarkData,
  language: Language,
  areaResult?: AreaResult,
) {
  const t = (key: DictKey, params?: Record<string, string | number>) =>
    interpolate(lookup(dictionaries[language], key), params)
  const locale = LOCALE_BY_LANGUAGE[language]

  if (!result) {
    alert(t('pdf.calculateFirst'))
    return
  }

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const doc = new jsPDF()

  const colors = {
    primary: [198, 232, 208] as [number, number, number],
    primaryDark: [156, 203, 171] as [number, number, number],
    neutral: [248, 249, 250] as [number, number, number],
    neutralMedium: [233, 236, 239] as [number, number, number],
    text: [52, 58, 64] as [number, number, number],
    textLight: [108, 117, 125] as [number, number, number],
    white: [255, 255, 255] as [number, number, number]
  }

  const pageWidth = doc.internal.pageSize.width
  const pageHeight = doc.internal.pageSize.height

  doc.setFillColor(...colors.primary)
  doc.rect(0, 0, 210, 50, 'F')

  doc.setFillColor(...colors.primaryDark)
  doc.rect(0, 0, 210, 8, 'F')

  doc.setTextColor(...colors.text)
  doc.setFontSize(24)
  doc.setFont('helvetica', 'bold')
  doc.text(t('pdf.title'), 14, 22)

  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...colors.textLight)
  const standardLabel = form.cultivarStandard === 'podium'
    ? 'Podium'
    : form.cultivarStandard === 'golden'
      ? 'Golden'
      : t('calculator.standardOther')
  doc.text(`${form.cultivarName || '-'} — ${standardLabel}`, 14, 29)

  if (clientData.clientName || clientData.farmName) {
    const boxX = 120
    const boxY = 14
    const maxTextWidth = 70

    doc.setDrawColor(...colors.primaryDark)
    doc.setLineWidth(0.5)
    doc.roundedRect(boxX, boxY, 76, 28, 2, 2, 'S')

    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...colors.text)

    let infoY = boxY + 5

    if (clientData.clientName) {
      doc.text(t('pdf.client'), boxX + 3, infoY)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)

      const clientLines = doc.splitTextToSize(clientData.clientName, maxTextWidth)
      doc.text(clientLines, boxX + 3, infoY + 4)
      infoY += 4 + (clientLines.length * 3.5) + 2
    }

    if (clientData.farmName) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.text(t('pdf.farm'), boxX + 3, infoY)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)

      const farmLines = doc.splitTextToSize(clientData.farmName, maxTextWidth)
      doc.text(farmLines, boxX + 3, infoY + 4)
    }
  }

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
  doc.text(t('pdf.issuedAt', { date: dateStr, time: timeStr }), 14, 45)

  let currentY = 60

  // Cultivation Info
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text(t('pdf.cultivarDataTitle'), 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    body: [
      [t('pdf.cultivarName'), form.cultivarName || '-'],
      [
        t('pdf.standard'),
        form.cultivarStandard === 'podium'
          ? 'Podium'
          : form.cultivarStandard === 'golden'
            ? 'Golden'
            : t('calculator.standardOther')
      ],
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
    fallback: string
  }

  const WATERMARK_TARGET_HEIGHT = 28
  const WATERMARK_MAX_WIDTH = 90
  const WATERMARK_SPACING = 20
  const WATERMARK_OPACITY = 0.07

  const watermarks: WatermarkConfig[] = [
    { url: watermarkData.partnerLogoUrl || null, fallback: '/logos/mhm/mhm_160.png' },
    { url: watermarkData.partnerBrandLogoUrl || null, fallback: '/logos/basso/basso_160.png' },
  ]

  const totalWatermarkH = (
    watermarks.length * WATERMARK_TARGET_HEIGHT + (watermarks.length - 1) * WATERMARK_SPACING
  )
  let watermarkY = (pageHeight - totalWatermarkH) / 2

  for (const wm of watermarks) {
    let data: string
    try {
      data = wm.url ? await loadImage(wm.url, 1600) : await fetchImageAsDataUrl(wm.fallback)
    } catch (e) {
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
      const { width: naturalW, height: naturalH } = await getImageDimensions(data)
      const renderH = WATERMARK_TARGET_HEIGHT
      const renderW = Math.min((naturalW / naturalH) * renderH, WATERMARK_MAX_WIDTH)

      doc.saveGraphicsState()
      doc.setGState(doc.GState({ opacity: WATERMARK_OPACITY }))
      doc.addImage(data, 'PNG', (pageWidth - renderW) / 2, watermarkY, renderW, renderH)
      doc.restoreGraphicsState()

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
  const sanitizeForFilename = (text: string): string => {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s-_]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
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

  // Hybrid System: Native Mobile Sharing or PC Download
  try {
    const pdfBlob = doc.output('blob')
    const file = new File([pdfBlob], filename, { type: 'application/pdf' })

    // Checks if the device supports sending files via the share sheet
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
          title: t('pdf.shareTitle', { appName: __APP_NAME__ }),
          text: t('pdf.shareText', {
              cultivar: form.cultivarName || t('pdf.cultivarFallback'),
              date: dateStr,
              appName: __APP_NAME__,
          }),
          files: [file],
      })
      return Promise.resolve()
    }
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return Promise.resolve()
    }
    console.warn('Falha ao acionar compartilhamento nativo, caindo para download padrão:', error)
  }

  // Fallback: If it's not mobile or if the sharing API isn't available, download it instead
  doc.save(filename)
  return Promise.resolve()
}
