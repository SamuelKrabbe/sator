import type { Language } from '@/i18n'

export interface ChangelogEntry {
  id: string
  /** YYYY-MM-DD; só mês e ano são exibidos. */
  date: string
  items: Record<Language, string[]>
}

/**
 * Texto de produto fica aqui, não nos dicionários, porque só cresce. Mais novo primeiro.
 * Escrito para o vendedor: uma frase curta por item, sem versões, sem jargão.
 */
export const CHANGELOG: ChangelogEntry[] = [
  {
    id: '2026-10',
    date: '2026-10-19',
    items: {
      pt: [
        'Escolha a cultivar pesquisando pelo nome.',
        'Calcule por meta de plantas e veja quantos kg por hectare são necessários.',
        'O histórico guarda seus cálculos, com busca e itens fixados no topo.',
        'As comparações também ficam no histórico.',
        'Toque em Enviar resumo para mandar o resultado como texto.',
        'Cada PDF enviado leva uma mensagem pronta para o cliente.',
        'O PDF agora cabe na tela do celular, e o formato A4 continua disponível.',
        'Instale o app no celular. Ele avisa quando você está sem internet.',
      ],
      en: [
        'Pick a cultivar by searching for its name.',
        'Calculate from a plant target and see how many kg per hectare you need.',
        'History keeps your calculations, with search and pinned items on top.',
        'Comparisons are saved in history too.',
        'Tap Send summary to share the result as text.',
        'Every PDF you send comes with a ready-made message for the client.',
        'The PDF now fits a phone screen, and the A4 format is still there.',
        'Install the app on your phone. It tells you when you are offline.',
      ],
      es: [
        'Elija el cultivar buscando por su nombre.',
        'Calcule por meta de plantas y vea cuántos kg por hectárea necesita.',
        'El historial guarda sus cálculos, con búsqueda y elementos fijados arriba.',
        'Las comparaciones también quedan en el historial.',
        'Toque en Enviar resumen para compartir el resultado como texto.',
        'Cada PDF enviado lleva un mensaje listo para el cliente.',
        'El PDF ahora cabe en la pantalla del celular, y el formato A4 sigue disponible.',
        'Instale la app en el celular. Le avisa cuando está sin internet.',
      ],
    },
  },
]
