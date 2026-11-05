import { toaster } from '@/components/ui'

export interface ShareTextMessages {
  copied: string
  failed: string
}

export type ShareTextOutcome = 'shared' | 'copied' | null

// navigator.share é chamado antes de qualquer await: precisa da ativação do clique, que
// um await anterior pode esgotar. Nunca rejeita; null é dispensa ou falha.
export async function shareOrCopyText(text: string, messages: ShareTextMessages): Promise<ShareTextOutcome> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (error) {
      if ((error as Error).name === 'AbortError') return null
      console.warn('Falha ao acionar compartilhamento nativo, copiando o texto:', error)
    }
  }

  try {
    await navigator.clipboard.writeText(text)
    toaster.create({ title: messages.copied, type: 'success', duration: 3000, closable: true })
    return 'copied'
  } catch (error) {
    console.warn('Falha ao copiar o texto:', error)
    toaster.create({ title: messages.failed, type: 'error', duration: 4000, closable: true })
    return null
  }
}
