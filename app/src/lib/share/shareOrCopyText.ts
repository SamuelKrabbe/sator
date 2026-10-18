import { toaster } from '@/components/ui'

export interface ShareTextMessages {
  copied: string
  failed: string
}

// Not awaited before navigator.share: it needs the click's user activation, which
// a preceding await can outlive.
export function shareOrCopyText(text: string, messages: ShareTextMessages): void {
  void run(text, messages)
}

async function run(text: string, messages: ShareTextMessages) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return
    } catch (error) {
      if ((error as Error).name === 'AbortError') return
      console.warn('Falha ao acionar compartilhamento nativo, copiando o texto:', error)
    }
  }

  try {
    await navigator.clipboard.writeText(text)
    toaster.create({ title: messages.copied, type: 'success', duration: 3000, closable: true })
  } catch (error) {
    console.warn('Falha ao copiar o texto:', error)
    toaster.create({ title: messages.failed, type: 'error', duration: 4000, closable: true })
  }
}
