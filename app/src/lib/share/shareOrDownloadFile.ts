export interface ShareableFile {
  blob: Blob
  filename: string
  mimeType: string
  shareTitle: string
  shareText: string
}

export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled'

export async function shareOrDownloadFile({
  blob,
  filename,
  mimeType,
  shareTitle,
  shareText,
}: ShareableFile): Promise<ShareOutcome> {
  try {
    const file = new File([blob], filename, { type: mimeType })

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: shareTitle, text: shareText, files: [file] })
      return 'shared'
    }
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return 'cancelled'
    }
    console.warn('Falha ao acionar compartilhamento nativo, caindo para download padrão:', error)
  }

  downloadFile(blob, filename)
  return 'downloaded'
}
