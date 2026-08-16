import { Cloudinary } from '@cloudinary/url-gen'
import { scale } from '@cloudinary/url-gen/actions/resize'
import { format } from '@cloudinary/url-gen/actions/delivery'
import { png } from '@cloudinary/url-gen/qualifiers/format'
import type { ClientData } from '@/features/calculator';
import type { DictKey } from '@/i18n';
import type { WatermarkData, WatermarkFallbacks } from './types';

declare const __APP_NAME__: string
declare const __APP_VERSION__: string

type Doc = import('jspdf').jsPDF
type Translate = (key: DictKey, params?: Record<string, string | number>) => string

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


// Every report in this app wears the same chrome — header band, client box,
// watermark pair, partner footer. It lives here so the comparison report and
// the single-calculation report cannot drift apart.
export const PDF_COLORS = {
  primary: [198, 232, 208] as [number, number, number],
  primaryDark: [156, 203, 171] as [number, number, number],
  accent: [47, 107, 74] as [number, number, number],
  neutral: [248, 249, 250] as [number, number, number],
  neutralMedium: [233, 236, 239] as [number, number, number],
  text: [52, 58, 64] as [number, number, number],
  textLight: [108, 117, 125] as [number, number, number],
  white: [255, 255, 255] as [number, number, number]
}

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
): Promise<boolean> {
  const colors = PDF_COLORS
  const pageWidth = doc.internal.pageSize.width
  const pageHeight = doc.internal.pageSize.height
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

// Every image is decoded once and then stamped on each page: a two-page
// comparison would otherwise pay for the fetch, the alpha bake and the
// embedded copy twice.
const stamps: { dataUrl: string; width: number; height: number }[] = []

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
      return false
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

    stamps.push({ dataUrl: faded, width: renderW, height: renderH })
  } catch (e) {
    console.warn(`Could not render watermark (${wm.fallback}):`, e)
  }
}

const footerY = pageHeight - 15

const logoH = 10
const logoY = footerY - 1
const gap = 7
const mhmW = 28.5
const bassoW = 24
const totalW = mhmW + gap + bassoW
const startX = (210 - totalW) / 2

let mhmData: string | null = null
try {
  mhmData = await fetchImageAsDataUrl('/logos/mhm/mhm_160.png')
} catch (e) {
  console.warn('Could not load MHM logo:', e)
}

let bassoData: string | null = null
try {
  bassoData = await fetchImageAsDataUrl('/logos/basso/basso_160.png')
} catch (e) {
  console.warn('Could not load Basso logo:', e)
}

// Watermark and footer are what make a page recognisable as ours, so every
// page carries them — a comparison report spills onto a second page, and
// drawing only on whichever page happened to be current left page one bare.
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

  if (mhmData) {
    doc.addImage(mhmData, 'PNG', startX, logoY, mhmW, logoH)
  }

  if (bassoData) {
    doc.addImage(bassoData, 'PNG', startX + mhmW + gap, logoY, bassoW, logoH)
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
}


  return true
}
