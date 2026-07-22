import {
    Button,
    Dialog,
    IconButton,
    Text,
    VStack,
    Portal,
    useBreakpointValue
} from "@chakra-ui/react";
import { useState, useEffect } from 'react';
import { FaHeadset } from "react-icons/fa6";
import { FaCommentDots } from "react-icons/fa";
import { toaster } from '@/components/ui';
import { useLanguage } from '@/i18n';

export function SupportDialog() {
    const { t } = useLanguage();
    const email = import.meta.env.VITE_SUPPORT_EMAIL;

    if (!email) {
        throw new Error('VITE_SUPPORT_EMAIL environment variable is not defined');
    }

    const subject = encodeURIComponent(t('support.mailSubject'));
    const body = encodeURIComponent(t('support.mailBody'));

    const mailtoLink = `mailto:${email}?subject=${subject}&body=${body}`;

    const [isOpen, setIsOpen] = useState(false);
    const isMobile = useBreakpointValue({ base: true, md: false })

    const handleSendFeedback = () => {
        window.location.href = mailtoLink
        setIsOpen(false)
        sessionStorage.setItem('feedbackPending', 'true')
    }

    useEffect(() => {
        const handleVisibilityChange = () => {
            if (
                document.visibilityState === 'visible' &&
                sessionStorage.getItem('feedbackPending') === 'true'
            ) {
                sessionStorage.removeItem('feedbackPending')

                toaster.create({
                    title: t('support.feedbackSentTitle'),
                    description: t('support.feedbackSentDescription'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                })
            }
        }

        document.addEventListener('visibilitychange', handleVisibilityChange)

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange)
        }
    }, [t])

    return (
        <>
            {isMobile ? (
                <IconButton
                    aria-label={t('support.ariaLabel')}
                    size="md"
                    variant="ghost"
                    color={{ _light: "pasture.700", _dark: "pasture.400" }}
                    _hover={{ bgColor: { _light: "pasture.50", _dark: "pasture.900" } }}
                    onClick={() => setIsOpen(true)
                    }
                >
                    <FaHeadset />
                </IconButton >
            ) : (
                <Button
                    size="md"
                    variant="solid"
                    color={{ _light: "pasture.700", _dark: "pasture.400" }}
                    _hover={{ bgColor: { _light: "pasture.50", _dark: "pasture.900" } }}
                    onClick={() => setIsOpen(true)}
                >
                    <FaHeadset />
                    {t('support.button')}
                </Button>
            )}
            <Dialog.Root open={isOpen} onOpenChange={(e) => setIsOpen(e.open)}>
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content>
                            <Dialog.Header display="flex" alignItems="center" gap={2}>
                                <FaCommentDots />
                                {t('support.dialogTitle')}
                            </Dialog.Header>

                            <Dialog.Body>
                                <VStack align="start" gap={4}>
                                    <Text>
                                        {t('support.body1')}
                                    </Text>
                                    <Text>
                                        {t('support.body2Prefix')}<b>{t('support.body2Bold')}</b>{t('support.body2Suffix')}
                                    </Text>
                                    <Text>
                                        {t('support.body3')}
                                    </Text>
                                    <Text>
                                        {t('support.body4')}
                                    </Text>
                                </VStack>
                            </Dialog.Body>

                            <Dialog.Footer>
                                <Button variant="ghost" color="danger" mr={3} onClick={() => setIsOpen(false)}>
                                    {t('common.cancel')}
                                </Button>
                                <Button
                                    variant="ghost"
                                    color="primary"
                                    mr={3}
                                    onClick={handleSendFeedback}
                                >
                                    {t('support.sendFeedback')}
                                </Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
        </>
    );
}
