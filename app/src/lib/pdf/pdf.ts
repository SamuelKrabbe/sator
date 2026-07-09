import { Cloudinary } from '@cloudinary/url-gen'
import { scale } from '@cloudinary/url-gen/actions/resize'
import { format } from '@cloudinary/url-gen/actions/delivery'
import { png } from '@cloudinary/url-gen/qualifiers/format'
import { formatValue, formatPercentage, formatCurrency } from '@/utils/formatting';
import { APP_LOCALE } from '@/i18n/locale';
import { 
  type AreaResult, 
  type FormState, 
  type Result 
} from '@/features/calculator';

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
  clientData: { clientName: string; farmName: string },
  watermarkData: { commercialPartner: string; seedBrand: string },
  areaResult?: AreaResult,
) {
  if (!result) {
    alert('Faça o cálculo antes de gerar o PDF.')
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
  doc.text('RELATÓRIO SPV', 14, 22)

  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...colors.textLight)
  doc.text('Análise de Sementes Puras e Viáveis', 14, 29)

  if (clientData.clientName || clientData.farmName) {
    const boxX = 120
    const boxY = 14

    doc.setDrawColor(...colors.primaryDark)
    doc.setLineWidth(0.5)
    doc.roundedRect(boxX, boxY, 76, 28, 2, 2, 'S')

    doc.setFontSize(8)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...colors.text)

    let infoY = boxY + 6

    if (clientData.clientName) {
      doc.text('CLIENTE', boxX + 3, infoY)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.text(clientData.clientName, boxX + 3, infoY + 5)
      infoY += 11
    }

    if (clientData.farmName) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8)
      doc.text('FAZENDA', boxX + 3, infoY)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.text(clientData.farmName, boxX + 3, infoY + 5)
    }
  }

  doc.setTextColor(...colors.textLight)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  const now = new Date()
  const dateStr = now.toLocaleDateString(APP_LOCALE, { day: '2-digit', month: 'long', year: 'numeric' })
  const timeStr = now.toLocaleTimeString(APP_LOCALE, { hour: '2-digit', minute: '2-digit' })
  doc.text(`Emitido em ${dateStr} às ${timeStr}`, 14, 45)

  let currentY = 60

  // Cultivation Info
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Dados da Cultivar', 14, currentY)

  const isCustomPMS = form.cultivarLine === 'other';

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Campo', 'Valor']],
    body: [
      ['Nome da Cultivar', form.cultivarName || '-'],
      [isCustomPMS ? 'PMS' : 'Linha', form.cultivarLine === 'podium' ? 'Podium' : form.cultivarLine === 'golden' ? 'Golden' : isCustomPMS ? formatValue(form.customPMS ?? '-', ' g') : '-'],
      ['Método de Plantio', form.plantationMethod === 'throw' ? 'A lanço' : 'Em linha'],
      ...(form.plantationMethod === 'inline'
        ? [['Espaçamento entre Linhas', formatValue(form.plantationLineSpacing, ' cm')]]
        : []),
    ],
    theme: 'plain',
    headStyles: { fillColor: colors.neutralMedium, textColor: colors.text, fontSize: 9, fontStyle: 'bold', halign: 'left', cellPadding: 2.5 },
    bodyStyles: { fontSize: 9, textColor: colors.text, cellPadding: 2 },
    columnStyles: { 0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 1: { cellWidth: 'auto', halign: 'left' } },
    alternateRowStyles: { fillColor: colors.neutral },
    margin: { left: 14, right: 14 },
  })

  // Seed Quality
  currentY = doc.lastAutoTable.finalY + 10
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Qualidade das Sementes', 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Parâmetro', 'Valor']],
    body: [
      ['Pureza', formatPercentage(form.purityPoint)],
      ['Viabilidade', formatPercentage(form.viability)],
      ['Pegamento de Planta', formatPercentage(form.germination)],
    ],
    theme: 'plain',
    headStyles: { fillColor: colors.neutralMedium, textColor: colors.text, fontSize: 9, fontStyle: 'bold', halign: 'left', cellPadding: 2.5 },
    bodyStyles: { fontSize: 9, textColor: colors.text, cellPadding: 2 },
    columnStyles: { 0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 1: { cellWidth: 'auto', halign: 'left' } },
    alternateRowStyles: { fillColor: colors.neutral },
    margin: { left: 14, right: 14 },
  })

  // Economic Info
  currentY = doc.lastAutoTable.finalY + 10
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Informações Econômicas', 14, currentY)

  autoTable(doc, {
    startY: currentY + 3,
    head: [['Campo', 'Valor']],
    body: [
      ['Peso por Hectare', formatValue(form.weightPerHectare, ' kg')],
      ['Preço por Kg', formatCurrency(form.pricePerKg)],
    ],
    theme: 'plain',
    headStyles: { fillColor: colors.neutralMedium, textColor: colors.text, fontSize: 9, fontStyle: 'bold', halign: 'left', cellPadding: 2.5 },
    bodyStyles: { fontSize: 9, textColor: colors.text, cellPadding: 2 },
    columnStyles: { 0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 1: { cellWidth: 'auto', halign: 'left' } },
    alternateRowStyles: { fillColor: colors.neutral },
    margin: { left: 14, right: 14 },
  })

  // Results
  currentY = doc.lastAutoTable.finalY + 10
  doc.setFillColor(...colors.primary)
  doc.rect(14, currentY - 5, 182, 9, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...colors.text)
  doc.text('Resultados Calculados', 18, currentY + 1)

  autoTable(doc, {
    startY: currentY + 4,
    head: [['Métrica', 'Valor']],
    body: [
      ...(form.plantationMethod === 'throw'
        ? [
          ['Sementes Puras e Viáveis por m²', formatValue(result.pureAndViableSeedsPerM2)],
          ['Plantas Estabelecidas por m²', formatValue(result.establishedPlantsPerM2)],
        ]
        : [
          ['Sementes Puras e Viáveis por Metro Linear', formatValue(result.pureAndViableSeedsPerLinearM)],
          ['Plantas Estabelecidas por Metro Linear', formatValue(result.establishedPlantsPerLinearM)],
        ]),
      ['Investimento por Hectare', formatCurrency(result.investmentPerHectare)],
    ],
    theme: 'plain',
    headStyles: { fillColor: colors.primaryDark, textColor: colors.text, fontSize: 9, fontStyle: 'bold', halign: 'left', cellPadding: 2.5 },
    bodyStyles: { fontSize: 9, textColor: colors.text, cellPadding: 2 },
    columnStyles: { 0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 1: { cellWidth: 'auto', halign: 'left', fontStyle: 'bold', textColor: colors.text } },
    alternateRowStyles: { fillColor: colors.neutral },
    margin: { left: 14, right: 14 },
  })

  // Area-specific results (optional)
  if (areaResult) {
    currentY = doc.lastAutoTable.finalY + 10
    doc.setFillColor(...colors.primary)
    doc.rect(14, currentY - 5, 182, 9, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...colors.text)
    doc.text('Resultados por Área Específica', 18, currentY + 1)

    autoTable(doc, {
      startY: currentY + 4,
      head: [['Métrica', 'Valor']],
      body: [
        ['Área', formatValue(areaResult.areaHa.toString(), ' ha')],
        ['Sementes Totais', formatValue(areaResult.totalSeeds.toString(), ' kg')],
        ['Investimento Total', formatCurrency(areaResult.totalInvestment)],
      ],
      theme: 'plain',
      headStyles: { fillColor: colors.primaryDark, textColor: colors.text, fontSize: 9, fontStyle: 'bold', halign: 'left', cellPadding: 2.5 },
      bodyStyles: { fontSize: 9, textColor: colors.text, cellPadding: 2 },
      columnStyles: { 0: { cellWidth: 125, fontStyle: 'bold', textColor: colors.textLight }, 1: { cellWidth: 'auto', halign: 'left', fontStyle: 'bold', textColor: colors.text } },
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
    { url: watermarkData.commercialPartner || null, fallback: '/logos/mhm/mhm_160.png' },
    { url: watermarkData.seedBrand || null, fallback: '/logos/basso/basso_160.png' },
  ]

  const totalWatermarkH = watermarks.length * WATERMARK_TARGET_HEIGHT + (watermarks.length - 1) * WATERMARK_SPACING
  let watermarkY = (pageHeight - totalWatermarkH) / 2

  for (const wm of watermarks) {
    try {
      const data = wm.url ? await loadImage(wm.url, 1600) : await fetchImageAsDataUrl(wm.fallback)
      const { width: naturalW, height: naturalH } = await getImageDimensions(data)
      const renderH = WATERMARK_TARGET_HEIGHT
      const renderW = Math.min((naturalW / naturalH) * renderH, WATERMARK_MAX_WIDTH)

      doc.saveGraphicsState()
      doc.setGState(doc.GState({ opacity: WATERMARK_OPACITY }))
      doc.addImage(data, 'PNG', (pageWidth - renderW) / 2, watermarkY, renderW, renderH)
      doc.restoreGraphicsState()

      watermarkY += renderH + WATERMARK_SPACING
    } catch (e) {
      console.warn(`Could not load watermark (${wm.fallback}):`, e)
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
  doc.text('Calculadora SPV · Documento gerado automaticamente', 105, footerY + 13, { align: 'center' })

  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const timestamp = `${day}-${month}-${year}`
  const cultivarSlug = form.cultivarName.toLowerCase().replace(/\s+/g, '-') || 'cultivar'
  const methodSlug = form.plantationMethod === 'throw' ? 'lanço' : 'linha'

  const { clientName, farmName } = clientData
  const nameParts = [clientName, farmName].filter(Boolean)

  const filename = nameParts.length > 0
    ? `relatório-spv_${nameParts.join('_')}_${timestamp}.pdf`
    : `relatório-spv_${cultivarSlug}_${methodSlug}_${timestamp}.pdf`

  doc.save(filename)
  return Promise.resolve()
}
