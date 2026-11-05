import { createPortal } from 'react-dom'
import { Button, Icon, useBreakpointValue } from '@chakra-ui/react'
import { MdAdd } from 'react-icons/md'
import { FAB_SIZE, MOBILE_NAV_TOTAL_HEIGHT } from '@/constants/layout'

interface CreateActionProps {
  label: string
  onClick: () => void
  disabled?: boolean
}

/** Abaixo de md, o FAB do M3 sobre a barra de navegação, como no Gmail e no Drive: um quadrado
    preenchido na app bar de 52px pesava mais que o título ao lado. */
export function CreateAction({ label, onClick, disabled }: CreateActionProps) {
  const inToolbar = useBreakpointValue({ base: false, md: true }, { ssr: false }) ?? false

  if (inToolbar) {
    return (
      <Button
        bg="primary"
        color="onPrimary"
        size="md"
        textStyle="label"
        flexShrink={0}
        _hover={{ bg: 'primaryHover' }}
        onClick={onClick}
        disabled={disabled}
      >
        <MdAdd />
        {label}
      </Button>
    )
  }

  // Portal para fora do slot da app bar: um ancestral com transform ou filter faria o `fixed`
  // ficar preso a ele.
  return createPortal(
    <Button
      aria-label={label}
      title={label}
      data-create-fab=""
      position="fixed"
      bottom={`calc(${MOBILE_NAV_TOTAL_HEIGHT} + var(--chakra-spacing-4))`}
      right="calc(var(--chakra-spacing-4) + env(safe-area-inset-right))"
      zIndex="sticky"
      w={FAB_SIZE}
      h={FAB_SIZE}
      minW={FAB_SIZE}
      p={0}
      borderRadius="fab"
      bg="primaryContainer"
      color="onPrimaryContainer"
      shadow="popover"
      onClick={onClick}
      disabled={disabled}
    >
      <Icon as={MdAdd} boxSize="24px" />
    </Button>,
    document.body,
  )
}
