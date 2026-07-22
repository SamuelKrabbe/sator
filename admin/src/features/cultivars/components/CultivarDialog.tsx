import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
} from "@chakra-ui/react";
import { useState, useEffect } from "react";
import { type CultivarResponse } from "@/features/cultivars";
import { useLanguage } from "@/i18n";

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: { name: string; pms_podium: string; pms_golden: string }) => Promise<void>;
    cultivar?: CultivarResponse | null; // if provided, it's edit mode
}

export function CultivarDialog({ open, onClose, onSubmit, cultivar }: Props) {
    const { t } = useLanguage();
    const isEdit = !!cultivar;
    const [name, setName] = useState("");
    const [pmsPodium, setPmsPodium] = useState("");
    const [pmsGolden, setPmsGolden] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (cultivar) {
            setName(cultivar.name);
            setPmsPodium(cultivar.pms_podium);
            setPmsGolden(cultivar.pms_golden);
        } else {
            setName("");
            setPmsPodium("");
            setPmsGolden("");
        }
    }, [cultivar, open]);

    const handleSubmit = async () => {
        setIsLoading(true);
        try {
            await onSubmit({ name, pms_podium: pmsPodium, pms_golden: pmsGolden });
            onClose();
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                    <Dialog.Header>
                        <Dialog.Title>{isEdit ? t('cultivarsDialog.editTitle') : t('cultivarsDialog.addTitle')}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Stack gap={4}>
                            <Field.Root>
                                <Field.Label>{t('cultivarsDialog.nameLabel')}</Field.Label>
                                <Input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder={t('cultivarsDialog.namePlaceholder')}
                                />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>{t('cultivarsDialog.pmsPodiumLabel')}</Field.Label>
                                <Input
                                    value={pmsPodium}
                                    onChange={(e) => setPmsPodium(e.target.value)}
                                    placeholder={t('cultivarsDialog.pmsPodiumLabel')}
                                />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>{t('cultivarsDialog.pmsGoldenLabel')}</Field.Label>
                                <Input
                                    value={pmsGolden}
                                    onChange={(e) => setPmsGolden(e.target.value)}
                                    placeholder={t('cultivarsDialog.pmsGoldenLabel')}
                                />
                            </Field.Root>
                        </Stack>
                    </Dialog.Body>
                    <Dialog.Footer gap={3}>
                        <Button
                            variant="ghost"
                            color="muted"
                            _hover={{ bg: "border", color: "text" }}
                            onClick={onClose}
                            disabled={isLoading}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            bg="primary"
                            color={{ _light: "white", _dark: "gray.900" }}
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                        >
                            {isEdit ? t('cultivarsDialog.saveButton') : t('cultivarsDialog.addConfirmButton')}
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
