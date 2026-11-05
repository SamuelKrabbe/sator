import type { ClientData } from '@/features/calculator';
import type { DictKey } from '@/i18n';
import { BASSO_WEBSITE_URL } from '@/constants/footer';
import type { WatermarkData, WatermarkFallbacks } from './types';
import { BUNDLED_FOOTER_ITEMS } from '@/features/footer/footerItems';
import type { FooterItem } from '@/features/footer/types';
import { layoutFooterLogos, loadLogos } from './logoRow';
import type { PdfLayoutSpec } from './layout';

declare const __APP_NAME__: string
declare const __APP_VERSION__: string

type Doc = import('jspdf').jsPDF
type Translate = (key: DictKey, params?: Record<string, string | number>) => string

// Uma data url já são os bytes; o connect-src da CSP bloquearia um fetch dela.
export async function fetchImageAsDataUrl(path: string): Promise<string> {
  if (path.startsWith('data:')) return path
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

async function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = reject
    img.src = dataUrl
  })
}

// Alpha gravado nos pixels: a prévia do WhatsApp pinta opacidade de ExtGState como bloco.
// Reamostrado ao tamanho carimbado: um logo inteiro de 1024px fazia um relatório de 3,9MB.
async function loadImageWithOpacity(
  dataUrl: string,
  opacity: number,
  targetPxHeight?: number
): Promise<{ dataUrl: string; width: number; height: number }> {
  const { width, height } = await getImageDimensions(dataUrl)
  const scale = targetPxHeight ? Math.min(1, targetPxHeight / height) : 1
  const pxHeight = Math.max(1, Math.round(height * scale))
  const pxWidth = Math.max(1, Math.round(width * scale))

  const canvas = document.createElement('canvas')
  canvas.width = pxWidth
  canvas.height = pxHeight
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

  ctx.imageSmoothingQuality = 'high'
  ctx.globalAlpha = opacity
  ctx.drawImage(img, 0, 0, pxWidth, pxHeight)

  return { dataUrl: canvas.toDataURL('image/png'), width, height }
}


// Uma moldura para todo relatório, para o de comparação e o de cálculo único não
// divergirem.
export const PDF_COLORS = {
  primary: [198, 232, 208] as [number, number, number],
  primaryDark: [156, 203, 171] as [number, number, number],
  accent: [47, 107, 74] as [number, number, number],
  neutral: [248, 249, 250] as [number, number, number],
  neutralMedium: [233, 236, 239] as [number, number, number],
  text: [52, 58, 64] as [number, number, number],
  textLight: [108, 117, 125] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  // logoPlateDark (gray.900): sem ele, arte de tinta clara some na página branca.
  logoPlateDark: [21, 26, 22] as [number, number, number],
}

const FOOTER_PLATE_PAD_MM = 1.2
const MM_PER_INCH = 25.4

export interface DrawnHeader {
  headerHeight: number
  dateStr: string
  timeStr: string
  now: Date
}

export function drawHeader(
  doc: Doc,
  headlineText: string,
  clientData: ClientData,
  t: Translate,
  locale: string,
  layout: PdfLayoutSpec,
): DrawnHeader {
  const colors = PDF_COLORS
  const { pageWidth, marginX, contentWidth, font, leading, header } = layout
  const beside = header.clientBox === 'side'
  const hasClientBox = Boolean(clientData.clientName || clientData.farmName)
  const boxWidth = beside ? header.boxWidth : contentWidth
  const boxInnerWidth = boxWidth - header.boxPad * 2
  const headlineMaxWidth = hasClientBox && beside
    ? pageWidth - marginX - boxWidth - header.boxGap - marginX
    : contentWidth

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(font.headline)
  const headlineLines: string[] = doc.splitTextToSize(headlineText, headlineMaxWidth)
  const lastHeadlineY = header.headlineY + (headlineLines.length - 1) * leading.headline

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(font.clientValue)
  const fields = [
    { label: t('pdf.client'), value: clientData.clientName },
    { label: t('pdf.farm'), value: clientData.farmName },
  ]
    .filter((field) => field.value)
    .map((field) => ({ ...field, lines: doc.splitTextToSize(field.value, boxInnerWidth) as string[] }))

  const dateY = lastHeadlineY + header.dateOffset
  // O celular não tem espaço ao lado do título, então a caixa fica sob a data.
  const boxY = beside ? 10 : dateY + 6
  const fieldsEndY = fields.reduce(
    (y, field) => y + header.labelToValue + field.lines.length * leading.clientValue + header.fieldGap,
    boxY + header.firstLabelY,
  )
  const boxBottomY = fieldsEndY - leading.clientValue - header.fieldGap + header.boxPad
  const headerHeight = beside
    ? Math.max(header.minHeight, dateY + header.bottomPad)
    : Math.max(header.minHeight, (hasClientBox ? boxBottomY : dateY) + header.bottomPad)
  const boxHeight = beside ? headerHeight - boxY - 8 : boxBottomY - boxY

  doc.setFillColor(...colors.primary)
  doc.rect(0, 0, pageWidth, headerHeight, 'F')

  doc.setFillColor(...colors.primaryDark)
  doc.rect(0, 0, pageWidth, 2.5, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(font.eyebrow)
  doc.setTextColor(...colors.accent)
  doc.text(t('pdf.title'), marginX, header.eyebrowY, { charSpace: 0.5 })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(font.headline)
  doc.setTextColor(...colors.text)
  headlineLines.forEach((line, i) => doc.text(line, marginX, header.headlineY + i * leading.headline))

  if (hasClientBox) {
    const boxX = beside ? pageWidth - marginX - boxWidth : marginX

    doc.setFillColor(...colors.white)
    doc.setDrawColor(...colors.primaryDark)
    doc.setLineWidth(0.4)
    doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 2, 2, 'FD')

    let infoY = boxY + header.firstLabelY
    for (const field of fields) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(font.clientLabel)
      doc.setTextColor(...colors.textLight)
      doc.text(field.label, boxX + header.boxPad, infoY, { charSpace: 0.3 })

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(font.clientValue)
      doc.setTextColor(...colors.text)
      doc.text(field.lines, boxX + header.boxPad, infoY + header.labelToValue)
      infoY += header.labelToValue + field.lines.length * leading.clientValue + header.fieldGap
    }
  }

  if (beside) {
    doc.setDrawColor(...colors.primaryDark)
    doc.setLineWidth(0.3)
    doc.line(marginX, dateY - 4, hasClientBox ? pageWidth - marginX - boxWidth - header.boxGap : pageWidth - marginX, dateY - 4)
  }

  doc.setTextColor(...colors[header.dateColor])
  doc.setFontSize(font.date)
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

  return { headerHeight, dateStr, timeStr, now }
}

export function clientNoticeLines(doc: Doc, t: Translate, layout: PdfLayoutSpec): string[] {
  doc.setFontSize(layout.font.footer)
  doc.setFont('helvetica', 'normal')
  return doc.splitTextToSize(t('pdf.clientDataNotice'), layout.contentWidth)
}

/** Retorna false quando o relatório tem de ser abandonado em vez de sair com a marca errada. */
export async function drawWatermarksAndFooter(
  doc: Doc,
  watermarkData: WatermarkData,
  watermarkFallbacks: WatermarkFallbacks,
  t: Translate,
  layout: PdfLayoutSpec,
  // O vendedor e a marca são da marca d'água; o rodapé mostra só estes.
  footerItems: FooterItem[] = BUNDLED_FOOTER_ITEMS,
): Promise<boolean> {
  const colors = PDF_COLORS
  const { pageWidth, pageHeight, marginX, watermark, footer } = layout
  const WATERMARK_OPACITY = 0.09
  // Um fantasma a 9% de alpha não precisa de mais; 300dpi só inflava o arquivo.
  const WATERMARK_DPI = 200

  // Todo substituto embutido é arte da Basso (BUNDLED_FALLBACK_LOGO); marcas não têm site próprio.
  const loaded = await loadLogos([
    { url: watermarkData.partnerLogoUrl || null, fallback: watermarkFallbacks.partnerLogo,
      link: watermarkData.partnerWebsiteUrl || undefined, fallbackLink: BASSO_WEBSITE_URL },
    { url: watermarkData.partnerBrandLogoUrl || null, fallback: watermarkFallbacks.partnerBrandLogo,
      fallbackLink: BASSO_WEBSITE_URL },
  ], fetchImageAsDataUrl)
  if (loaded === null) {
    console.warn('A logo that nothing may stand in for failed to load; refusing the report.')
    return false
  }

  // Decodificado uma vez e carimbado por página: senão um relatório de duas páginas pagaria
  // o fetch e a gravação do alpha duas vezes.
  const stamps: { dataUrl: string; width: number; height: number }[] = []

  for (const logo of loaded) {
    try {
      const { width: naturalW, height: naturalH } = await getImageDimensions(logo.dataUrl)
      const aspect = naturalW / naturalH
      const idealH = Math.sqrt(watermark.targetArea / aspect)
      const fit = Math.min(1, watermark.maxWidth / (idealH * aspect), watermark.maxHeight / idealH)
      const renderH = idealH * fit
      const renderW = renderH * aspect

      const { dataUrl: faded } = await loadImageWithOpacity(
        logo.dataUrl,
        WATERMARK_OPACITY,
        Math.round((renderH / MM_PER_INCH) * WATERMARK_DPI),
      )

      stamps.push({ dataUrl: faded, width: renderW, height: renderH })
    } catch (e) {
      console.warn(`Could not render watermark (${logo.source}):`, e)
    }
  }

  const totalWatermarkH = stamps.reduce((sum, stamp) => sum + stamp.height, 0)
    + Math.max(0, stamps.length - 1) * watermark.spacing

  const ruleY = pageHeight - footer.top
  const logoY = ruleY + footer.logoOffset

  const footerPx = Math.round((footer.logoHeight / MM_PER_INCH) * 300)
  const footerImages: { dataUrl: string; aspect: number; link?: string; plate: FooterItem['plate'] }[] = []
  for (const entry of footerItems) {
    try {
      const { dataUrl, width, height } = await loadImageWithOpacity(await fetchImageAsDataUrl(entry.logo), 1, footerPx)
      footerImages.push({ dataUrl, aspect: width / height, link: entry.link, plate: entry.plate })
    } catch (e) {
      console.warn(`Could not render footer logo (${entry.name}):`, e)
    }
  }
  const footerSlots = layoutFooterLogos(footerImages.map((f) => f.aspect), layout)

  doc.setFontSize(layout.font.footer)
  doc.setFont('helvetica', 'normal')
  const footerLines: string[] = doc.splitTextToSize(
    t('pdf.footer', { appName: __APP_NAME__, version: __APP_VERSION__ }),
    layout.contentWidth,
  )

  const noticeLines = footer.clientNotice ? clientNoticeLines(doc, t, layout) : []

  // Toda página os leva: uma comparação transborda para a segunda página, e desenhar só
  // na atual deixava a primeira vazia.
  const pageCount = doc.getNumberOfPages()

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
    doc.setPage(pageNumber)

    let watermarkY = (pageHeight - totalWatermarkH) / 2
    for (const stamp of stamps) {
      doc.addImage(stamp.dataUrl, 'PNG', (pageWidth - stamp.width) / 2, watermarkY, stamp.width, stamp.height)
      watermarkY += stamp.height + watermark.spacing
    }

    doc.setDrawColor(...colors.primaryDark)
    doc.setLineWidth(0.4)
    doc.line(marginX, ruleY, pageWidth - marginX, ruleY)

    if (footer.fill) {
      doc.setFillColor(...colors.neutral)
      doc.rect(0, ruleY + 1, pageWidth, 22, 'F')
    }

    footerImages.forEach((img, i) => {
      const slot = footerSlots[i]
      const y = logoY + (footer.logoHeight - slot.height) / 2
      let art = { x: slot.x, y, width: slot.width, height: slot.height }
      if (img.plate === 'dark') {
        // Recuado dentro do slot, não com padding para fora: uma placa com padding batia na
        // linha de texto sob a fileira.
        const pad = FOOTER_PLATE_PAD_MM
        const height = slot.height - 2 * pad
        const width = height * img.aspect
        art = { x: slot.x + (slot.width - width) / 2, y: y + pad, width, height }
        doc.setFillColor(...colors.logoPlateDark)
        doc.roundedRect(art.x - pad, y, width + 2 * pad, slot.height, pad, pad, 'F')
      }
      doc.addImage(img.dataUrl, 'PNG', art.x, art.y, art.width, art.height)
      if (img.link) doc.link(art.x, art.y, art.width, art.height, { url: img.link })
    })

    doc.setFontSize(layout.font.footer)
    doc.setTextColor(...colors.textLight)
    doc.setFont('helvetica', 'normal')
    footerLines.forEach((line, i) => {
      doc.text(line, pageWidth / 2, ruleY + footer.textOffset + i * layout.leading.footer, { align: 'center' })
    })
    noticeLines.forEach((line, i) => {
      const y = ruleY + footer.textOffset + (footerLines.length + i) * layout.leading.footer
      doc.text(line, pageWidth / 2, y, { align: 'center' })
    })
  }

  return true
}
