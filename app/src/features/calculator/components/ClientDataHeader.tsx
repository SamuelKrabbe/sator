import { Dialog, Icon, IconButton, Text } from '@chakra-ui/react';
import { MdBadge, MdInfoOutline } from 'react-icons/md';
import { ToggleTip } from '@/components/ui';
import { useLanguage } from '@/i18n';

/**
 * Compartilhado pelos dois diálogos de relatório: pedem os mesmos dois campos com a
 * mesma promessa, e o de comparação já tinha se desviado deste formato.
 */
export function ClientDataHeader() {
    const { t } = useLanguage();

    return (
        <Dialog.Header display="flex" alignItems="center" gap={2}>
            {/* Um tamanho de caixa para os dois ícones e um textStyle para o título: cada
                um dos três se dimensionava por um font-size diferente. */}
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
