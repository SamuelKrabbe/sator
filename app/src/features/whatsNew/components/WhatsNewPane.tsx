import { useEffect } from 'react'
import { Box, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { useWhatsNew } from '../hooks/useWhatsNew'

function monthAndYear(date: string, locale: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const text = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, day))
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)
}

/** Corpo do terceiro painel da folha de conta; a folha desenha o cabeçalho e o botão voltar. */
export function WhatsNewPane() {
  const { t, locale } = useLanguage()
  const { entries, markSeen } = useWhatsNew()

  useEffect(() => {
    markSeen()
  }, [markSeen])

  if (entries.length === 0) {
    return (
      <Text textStyle="body" color="muted" px={4} pb={4}>
        {t('whatsNew.empty')}
      </Text>
    )
  }

  return (
    <Box px={4} pb={4}>
      {entries.map((entry) => (
        <Box key={entry.id} pt={2}>
          <Text as="h3" textStyle="label" color="muted">
            {monthAndYear(entry.date, locale)}
          </Text>
          <Box as="ul" listStyleType="disc" ps={4} pt={2}>
            {entry.items.map((item) => (
              <Text as="li" key={item} textStyle="body" color="text" pb={2}>
                {item}
              </Text>
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  )
}
