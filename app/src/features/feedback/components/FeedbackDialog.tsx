import {
    Button,
    Dialog,
    Textarea,
    VStack,
    Text,
    Portal,
} from "@chakra-ui/react";
import { useState } from 'react';
import { MdChatBubbleOutline } from "react-icons/md";
import { toaster } from '@/components/ui';
import { FormSelect } from '@/components/common';
import { useLanguage } from '@/i18n';
import { sendFeedback, enqueueFeedback } from '@/features/feedback';
import type { FeedbackCategory } from '@/features/feedback';

export function FeedbackDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const { t } = useLanguage();
    const { open, onOpenChange } = props;

    const [category, setCategory] = useState<string>("");
    const [message, setMessage] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    const categoryOptions = [
        { value: "bug", label: t('feedback.categoryBug') },
        { value: "feedback", label: t('feedback.categoryFeedback') },
        { value: "other", label: t('feedback.categoryOther') },
    ];

    const reset = () => {
        setCategory("");
        setMessage("");
        onOpenChange(false);
    };

    const handleSubmit = async () => {
        if (!category || !message.trim()) return;

        const payload = { category: category as FeedbackCategory, message: message.trim() };
        setIsSubmitting(true);

        try {
            if (!navigator.onLine) {
                await enqueueFeedback(payload);
                toaster.create({
                    title: t('feedback.queuedTitle'),
                    description: t('feedback.queuedDescription'),
                    type: "info",
                    duration: 4000,
                    closable: true,
                });
            } else {
                try {
                    await sendFeedback(payload);
                    toaster.create({
                        title: t('feedback.sentTitle'),
                        description: t('feedback.sentDescription'),
                        type: "success",
                        duration: 3000,
                        closable: true,
                    });
                } catch (err) {
                    // fetch rejects with a TypeError on network failure (before any
                    // HTTP response), distinct from the plain Error parseResponse
                    // throws for a server-returned error - only the former should
                    // be queued for retry, the latter would just fail again.
                    if (err instanceof TypeError) {
                        await enqueueFeedback(payload);
                        toaster.create({
                            title: t('feedback.queuedTitle'),
                            description: t('feedback.queuedDescription'),
                            type: "info",
                            duration: 4000,
                            closable: true,
                        });
                    } else {
                        throw err;
                    }
                }
            }
            reset();
        } catch {
            toaster.create({
                title: t('feedback.errorTitle'),
                description: t('feedback.errorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={(e) => onOpenChange(e.open)}>
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content>
                            <Dialog.Header display="flex" alignItems="center" gap={2}>
                                <MdChatBubbleOutline />
                                {t('feedback.dialogTitle')}
                            </Dialog.Header>

                            <Dialog.Body>
                                <VStack align="stretch" gap={4}>
                                    <FormSelect
                                        label={t('feedback.categoryLabel')}
                                        value={category}
                                        options={categoryOptions}
                                        onChange={setCategory}
                                    />
                                    <VStack align="start" gap={1.5}>
                                        <Text fontSize="xs" fontWeight="medium" color="text">
                                            {t('feedback.messageLabel')}
                                        </Text>
                                        <Textarea
                                            value={message}
                                            onChange={(e) => setMessage(e.target.value)}
                                            placeholder={t('feedback.messagePlaceholder')}
                                            rows={5}
                                        />
                                    </VStack>
                                </VStack>
                            </Dialog.Body>

                            <Dialog.Footer>
                                <Button variant="ghost" color="danger" mr={3} onClick={reset}>
                                    {t('common.cancel')}
                                </Button>
                                <Button
                                    variant="ghost"
                                    color="primary"
                                    mr={3}
                                    onClick={handleSubmit}
                                    disabled={!category || !message.trim() || isSubmitting}
                                    loading={isSubmitting}
                                >
                                    {t('feedback.submit')}
                                </Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
    );
}
