import { Box, Text } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { useNewBadge } from '../hooks/useNewBadge'
import type { NewFeatureId } from '../storage'

interface NewBadgeProps {
  featureId: NewFeatureId
  // A dot rides the corner of an icon button; a pill sits beside a text control.
  variant: 'dot' | 'pill'
}

export function NewBadge({ featureId, variant }: NewBadgeProps) {
  const { t } = useLanguage()
  const { isNew } = useNewBadge(featureId)

  if (!isNew) return null

  if (variant === 'dot') {
    return (
      <Box
        data-new-badge={featureId}
        aria-hidden="true"
        position="absolute"
        top="2.5"
        insetEnd="2.5"
        boxSize="1.5"
        borderRadius="full"
        bg="danger"
        pointerEvents="none"
      />
    )
  }

  return (
    <Text
      as="span"
      data-new-badge={featureId}
      textStyle="label"
      px="2"
      borderRadius="full"
      bg="primaryContainer"
      color="onPrimaryContainer"
      whiteSpace="nowrap"
    >
      {t('common.new')}
    </Text>
  )
}
