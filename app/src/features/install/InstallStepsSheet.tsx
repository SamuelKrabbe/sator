import { HStack, Icon, Text, VStack } from '@chakra-ui/react'
import { MdAddBox, MdIosShare } from 'react-icons/md'
import { BottomSheet } from '@/components/common/BottomSheet'
import { useLanguage, type DictKey } from '@/i18n'
import { closeIosSteps } from './installPrompt'
import { useInstall } from './useInstall'

const STEPS: { icon: React.ElementType; labelKey: DictKey }[] = [
  { icon: MdIosShare, labelKey: 'install.iosStepShare' },
  { icon: MdAddBox, labelKey: 'install.iosStepAdd' },
]

/** O Safari não tem API de instalação, então a única ajuda possível é dizer onde fica o botão. */
export function InstallStepsSheet() {
  const { t } = useLanguage()
  const { availability, iosStepsOpen } = useInstall()

  return (
    <BottomSheet
      open={iosStepsOpen && availability === 'ios'}
      onOpenChange={(next) => {
        if (!next) closeIosSteps()
      }}
      title={t('install.iosTitle')}
      fitContent
    >
      <VStack as="ol" align="stretch" gap={4} listStyleType="none" m={0} p={0}>
        {STEPS.map(({ icon, labelKey }, index) => (
          <HStack as="li" key={labelKey} gap={3}>
            <Text textStyle="label" color="muted" aria-hidden="true">
              {index + 1}
            </Text>
            <Icon as={icon} boxSize="20px" color="primary" flexShrink={0} />
            <Text textStyle="body">{t(labelKey)}</Text>
          </HStack>
        ))}
      </VStack>
    </BottomSheet>
  )
}
