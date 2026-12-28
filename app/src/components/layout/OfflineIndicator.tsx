import { Flex, Icon } from '@chakra-ui/react'
import { AnimatePresence, motion } from 'motion/react'
import { MdCloudOff } from 'react-icons/md'
import { ToggleTip } from '@/components/ui'
import { useAuth } from '@/features/auth'
import { useOffline } from '@/features/events'
import { useLanguage } from '@/i18n'
import { readDataAge } from '@/lib/syncStamps'
import { springs } from '@/theme/springs'

const { stiffness, damping, mass } = springs.standard.spatial.default
const fade = springs.standard.effects.default
const hidden = { opacity: 0, x: 16 }
const transition = {
  x: { type: 'spring', stiffness, damping, mass },
  opacity: { type: 'spring', stiffness: fade.stiffness, damping: fade.damping, mass: fade.mass },
} as const

// Só enquanto offline, como no Google Docs: uma marca "online" permanente seria ruído.
export function OfflineIndicator() {
  const offline = useOffline()

  return (
    <AnimatePresence>
      {offline ? (
        <motion.div key="offline" initial={hidden} animate={{ opacity: 1, x: 0 }} exit={hidden} transition={transition} style={{ flexShrink: 0 }}>
          <OfflineButton />
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

function OfflineButton() {
  const { t, locale } = useLanguage()
  const { brand } = useAuth()

  const age = readDataAge(brand?.id ?? '')
  const detail =
    age === null
      ? `${t('header.offlineLabel')}.`
      : t('header.offlineDetail', {
          when: new Intl.DateTimeFormat(locale, {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }).format(age),
        })

  return (
    <ToggleTip content={detail} contentProps={{ textAlign: 'center' }}>
      <Flex
        as="button"
        aria-label={t('header.offlineLabel')}
        align="center"
        justify="center"
        boxSize="48px"
        flexShrink={0}
        borderRadius="full"
        color="muted"
        _hover={{ bg: 'surfaceContainer.high', cursor: 'pointer' }}
      >
        {/* 24px como o glifo do histórico ao lado: um glifo de 20px na mesma caixa de 48px parecia um vão a mais. */}
        <Icon as={MdCloudOff} boxSize="24px" />
      </Flex>
    </ToggleTip>
  )
}
