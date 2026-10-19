import { Button, Dialog, Portal } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'

interface ConfirmDialogProps {
  open: boolean
  title: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

// The one confirmation the app asks for: clearing everything. A single item is undone
// with a snackbar instead, so this is deliberately not configurable.
export function ConfirmDialog({ open, title, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const { t } = useLanguage()

  return (
    <Dialog.Root role="alertdialog" open={open} onOpenChange={(e) => !e.open && onCancel()}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content borderRadius="surface" p={2} maxW="sm" w="full">
            <Dialog.Header>
              <Dialog.Title textStyle="cardTitle">{title}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Footer gap={3} pt={4}>
              <Button variant="ghost" color="muted" flex={1} onClick={onCancel}>
                {t('common.cancel')}
              </Button>
              <Button bg="danger" color="onDanger" _hover={{ bg: 'danger.hover' }} flex={1} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
