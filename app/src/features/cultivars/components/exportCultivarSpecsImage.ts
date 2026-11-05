// Os hexes daqui DEVEM ficar idênticos byte a byte a theme/tokens.ts: isto pinta antes
// de os tokens do Chakra existirem, então não pode lê-los.

export interface CultivarSpecsImageParams {
  specsElement: HTMLElement
  cultivarName: string
  subtitle: string
  isDark: boolean
}

export async function buildCultivarSpecsImageBlob({
  specsElement,
  cultivarName,
  subtitle,
  isDark,
}: CultivarSpecsImageParams): Promise<Blob> {
  const { domToCanvas } = await import('modern-screenshot')
  const scale = 3
  // Espelha src/theme/semantic.ts (surface/text/muted) para a exportação seguir o
  // modo em que o app estiver.
  const bgColor = isDark ? '#232924' : '#ffffff'
  const titleColor = isDark ? '#F2F5F3' : '#232924'
  const subtitleColor = isDark ? '#D1D6D2' : '#4E554F'

  const specsCanvas = await domToCanvas(specsElement, { backgroundColor: bgColor, scale })

  // O título fica em Drawer.Header, uma subárvore DOM separada das specs (Drawer.Body),
  // então é desenhado direto em vez de capturado.
  const padding = 24 * scale
  const titleFontSize = 22 * scale
  const subtitleFontSize = 13 * scale
  const titleBlockHeight = titleFontSize + subtitleFontSize + 14 * scale
  const width = Math.max(specsCanvas.width, 400 * scale) + padding * 2
  const height = padding + titleBlockHeight + padding + specsCanvas.height + padding

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')

  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, width, height)

  const fontFamily = '"Inter Variable", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  ctx.textBaseline = 'top'
  ctx.fillStyle = titleColor
  ctx.font = `700 ${titleFontSize}px ${fontFamily}`
  ctx.fillText(cultivarName, padding, padding)

  ctx.fillStyle = subtitleColor
  ctx.font = `500 ${subtitleFontSize}px ${fontFamily}`
  ctx.fillText(subtitle, padding, padding + titleFontSize + 6 * scale)

  ctx.drawImage(specsCanvas, padding, padding + titleBlockHeight + padding)

  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => b ? resolve(b) : reject(new Error('Canvas toBlob failed')), 'image/png')
  })
}
