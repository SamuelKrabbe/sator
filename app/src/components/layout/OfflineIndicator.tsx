import { Flex, Icon } from '@chakra-ui/react'
import { MdCloudOff } from 'react-icons/md'
import { ToggleTip } from '@/components/ui'
import { useAuth } from '@/features/auth'
import { useOffline } from '@/features/events'
import { useLanguage } from '@/i18n'
import { readDataAge } from '@/lib/syncStamps'

// Only while offline, as Google Docs does: a permanent "online" mark would be noise.
export function OfflineIndicator() {
  const { t, locale } = useLanguage()
  const { brand } = useAuth()
  const offline = useOffline()

  if (!offline) return null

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
        _hover={{ bg: 'surfaceContainer', cursor: 'pointer' }}
      >
        <Icon as={MdCloudOff} boxSize="20px" />
      </Flex>
    </ToggleTip>
  )
}
