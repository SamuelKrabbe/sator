import { createPortal } from 'react-dom'
import { Button, Icon, useBreakpointValue } from '@chakra-ui/react'
import { MdAdd } from 'react-icons/md'
import { FAB_SIZE, MOBILE_NAV_TOTAL_HEIGHT } from '@/constants/layout'

interface CreateActionProps {
  label: string
  onClick: () => void
  disabled?: boolean
}

// A page's create action, placed last in PageActions. Below md it is M3's FAB over
// the navigation bar, as in Gmail and Drive: a filled square in the 52px app bar
// outweighed the title it sat next to.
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

  // Portalled out of the app bar's slot: a transformed or filtered ancestor would
  // turn `fixed` into "fixed to that ancestor".
  return createPortal(
    <Button
      aria-label={label}
      title={label}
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
