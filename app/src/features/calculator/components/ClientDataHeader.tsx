import { Button, Dialog, Text } from '@chakra-ui/react';
import { MdBadge, MdInfoOutline } from 'react-icons/md';
import { ToggleTip } from '@/components/ui';
import { useLanguage } from '@/i18n';

// Shared by both report dialogs: they ask for the same two fields under the
// same promise, and the comparison one had already drifted out of this shape.
export function ClientDataHeader() {
    const { t } = useLanguage();

    return (
        <Dialog.Header display="flex" alignItems="center" gap={2}>
            <MdBadge />
            <Text fontWeight="semibold">
                {t('calculator.clientDataTitle')}
            </Text>

            <ToggleTip
                content={t('calculator.clientDataTooltip')}
                contentProps={{
                    maxW: "250px",
                    textAlign: "center"
                }}
            >
                <Button
                    size="xs"
                    variant="ghost"
                    color="muted"
                    aria-label={t('calculator.infoAriaLabel')}
                    _hover={{ bgColor: "border" }}
                    _open={{ bgColor: "border" }}
                >
                    <MdInfoOutline />
                </Button>
            </ToggleTip>
        </Dialog.Header>
    );
}
