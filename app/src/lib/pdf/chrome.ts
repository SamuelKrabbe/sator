import type { ClientData } from '@/features/calculator';
import type { DictKey } from '@/i18n';
import { BASSO_WEBSITE_URL } from '@/constants/credits';
import type { WatermarkData, WatermarkFallbacks } from './types';
import { BUNDLED_CREDITS } from '@/features/credits/footerCredits';
import type { FooterCredit } from '@/features/credits/types';
import { FOOTER_LOGO_HEIGHT_MM, layoutFooterLogos, loadLogos } from './logoRow';

declare const __APP_NAME__: string
declare const __APP_VERSION__: string

type Doc = import('jspdf').jsPDF
type Translate = (key: DictKey, params?: Record<string, string | number>) => string

// A data url is already the bytes; the CSP's connect-src would block fetching it.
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

// Alpha baked into the pixels rather than ExtGState opacity: some renderers,
// WhatsApp's preview among them, paint the transparency group as an opaque block.
// Resampled to the size it is actually stamped at: a 1024px brand logo embedded
// whole put a 3.9MB watermark in a report nobody can share over WhatsApp.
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


// One chrome for every report, so the comparison and single-calculation reports
// cannot drift apart.
export const PDF_COLORS = {
  primary: [198, 232, 208] as [number, number, number],
  primaryDark: [156, 203, 171] as [number, number, number],
  accent: [47, 107, 74] as [number, number, number],
  neutral: [248, 249, 250] as [number, number, number],
  neutralMedium: [233, 236, 239] as [number, number, number],
  text: [52, 58, 64] as [number, number, number],
  textLight: [108, 117, 125] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  // logoPlateDark (gray.900): light-ink artwork disappears on the white page without it.
  logoPlateDark: [21, 26, 22] as [number, number, number],
}

const FOOTER_PLATE_PAD_MM = 1.2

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
): DrawnHeader {
  const colors = PDF_COLORS
const pageWidth = doc.internal.pageSize.width
const marginX = 14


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


  return { headerHeight, dateStr, timeStr, now }
}

/** Returns false when a report must be abandoned rather than mis-branded. */
export async function drawWatermarksAndFooter(
  doc: Doc,
  watermarkData: WatermarkData,
  watermarkFallbacks: WatermarkFallbacks,
  t: Translate,
  // The seller and the brand belong to the watermark; the footer credits only these.
  footerCredits: FooterCredit[] = BUNDLED_CREDITS,
): Promise<boolean> {
  const colors = PDF_COLORS
  const pageWidth = doc.internal.pageSize.width
  const pageHeight = doc.internal.pageSize.height
// Sized by ink area rather than by height: a near-square partner mark and a wide
// wordmark set to the same height read as two very different logos.
const WATERMARK_TARGET_AREA = 2200
const WATERMARK_MAX_WIDTH = 120
const WATERMARK_MAX_HEIGHT = 60
const WATERMARK_SPACING = 18
const WATERMARK_OPACITY = 0.09
// A ghost at 9% alpha needs no more; 300dpi only inflated the file.
const WATERMARK_DPI = 200
const MM_PER_INCH = 25.4

// Every bundled stand-in is Basso's artwork (BUNDLED_FALLBACK_LOGO); brands have no site of their own.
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

// Decoded once and stamped per page: a two-page report would otherwise pay for the
// fetch and alpha bake twice.
const stamps: { dataUrl: string; width: number; height: number }[] = []

for (const logo of loaded) {
  try {
    const { width: naturalW, height: naturalH } = await getImageDimensions(logo.dataUrl)
    const aspect = naturalW / naturalH
    const idealH = Math.sqrt(WATERMARK_TARGET_AREA / aspect)
    const fit = Math.min(1, WATERMARK_MAX_WIDTH / (idealH * aspect), WATERMARK_MAX_HEIGHT / idealH)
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
  + Math.max(0, stamps.length - 1) * WATERMARK_SPACING

const footerY = pageHeight - 15

const logoY = footerY - 1

const footerPx = Math.round((FOOTER_LOGO_HEIGHT_MM / MM_PER_INCH) * 300)
const footerImages: { dataUrl: string; aspect: number; link?: string; plate: FooterCredit['plate'] }[] = []
for (const credit of footerCredits) {
  try {
    const { dataUrl, width, height } = await loadImageWithOpacity(await fetchImageAsDataUrl(credit.logo), 1, footerPx)
    footerImages.push({ dataUrl, aspect: width / height, link: credit.link, plate: credit.plate })
  } catch (e) {
    console.warn(`Could not render footer logo (${credit.name}):`, e)
  }
}
const footerSlots = layoutFooterLogos(footerImages.map((f) => f.aspect), 210)

// Every page carries them: a comparison spills onto a second page, and drawing
// only on the current one left page one bare.
const pageCount = doc.getNumberOfPages()

for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
  doc.setPage(pageNumber)

  let watermarkY = (pageHeight - totalWatermarkH) / 2
  for (const stamp of stamps) {
    doc.addImage(stamp.dataUrl, 'PNG', (pageWidth - stamp.width) / 2, watermarkY, stamp.width, stamp.height)
    watermarkY += stamp.height + WATERMARK_SPACING
  }

  doc.setDrawColor(...colors.primaryDark)
  doc.setLineWidth(0.4)
  doc.line(14, footerY - 5, 196, footerY - 5)

  doc.setFillColor(...colors.neutral)
  doc.rect(0, footerY - 4, 210, 22, 'F')

  footerImages.forEach((img, i) => {
    const slot = footerSlots[i]
    const y = logoY + (FOOTER_LOGO_HEIGHT_MM - slot.height) / 2
    let art = { x: slot.x, y, width: slot.width, height: slot.height }
    if (img.plate === 'dark') {
      // Inset inside the slot rather than padded out of it: a padded plate ran into
      // the line of text under the row.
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

  doc.setFontSize(7)
  doc.setTextColor(...colors.textLight)
  doc.setFont('helvetica', 'normal')
  doc.text(
    t('pdf.footer', { appName: __APP_NAME__, version: __APP_VERSION__ }),
    105,
    footerY + 13,
    { align: 'center' }
  )
}


  return true
}
