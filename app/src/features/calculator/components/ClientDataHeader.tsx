import { Dialog, Icon, IconButton, Text } from '@chakra-ui/react';
import { MdBadge, MdInfoOutline } from 'react-icons/md';
import { ToggleTip } from '@/components/ui';
import { useLanguage } from '@/i18n';

// Shared by both report dialogs: they ask for the same two fields under the
// same promise, and the comparison one had already drifted out of this shape.
export function ClientDataHeader() {
    const { t } = useLanguage();

    return (
        <Dialog.Header display="flex" alignItems="center" gap={2}>
            {/* One box size for both icons and one textStyle for the title: each of
                the three used to size itself off a different font-size. */}
            <Icon as={MdBadge} boxSize={5} color="muted" flexShrink={0} />
            <Text textStyle="cardTitle" color="text">
                {t('calculator.clientDataTitle')}
            </Text>

            <ToggleTip
                content={t('calculator.clientDataTooltip')}
                contentProps={{
                    maxW: "250px",
                    textAlign: "center"
                }}
            >
                <IconButton
                    size="xs"
                    variant="ghost"
                    color="muted"
                    borderRadius="full"
                    aria-label={t('calculator.infoAriaLabel')}
                    _hover={{ bgColor: "border" }}
                    _open={{ bgColor: "border" }}
                >
                    <Icon as={MdInfoOutline} boxSize={5} />
                </IconButton>
            </ToggleTip>
        </Dialog.Header>
    );
}
