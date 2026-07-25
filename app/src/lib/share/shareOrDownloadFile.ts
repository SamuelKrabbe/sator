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

export async function shareOrDownloadFile({ blob, filename, mimeType, shareTitle, shareText }: ShareableFile) {
  try {
    const file = new File([blob], filename, { type: mimeType })

    // Checks if the device supports sending files via the share sheet
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: shareTitle, text: shareText, files: [file] })
      return
    }
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      return
    }
    console.warn('Falha ao acionar compartilhamento nativo, caindo para download padrão:', error)
  }

  // Fallback: If it's not mobile or if the sharing API isn't available, download it instead
  downloadFile(blob, filename)
}
