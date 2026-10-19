import {
    CloseButton,
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Checkbox,
    HStack,
    Text,
    Portal,
} from "@chakra-ui/react";
import { useState, useEffect, useMemo } from "react";
import { MdInfoOutline } from "react-icons/md";
import { type CultivarResponse, useCultivars } from "@/features/cultivars";
import { AppCombobox, ToggleTip } from "@/components/ui";
import { FormField } from "@/components/common";
import { useLanguage } from "@/i18n";

export interface CultivarSubmitData {
    name: string;
    is_brs: boolean;
    species?: string;
}

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: CultivarSubmitData) => Promise<void>;
    cultivar?: CultivarResponse | null; // if provided, it's edit mode
}

// Auto-ticks on a ^brs prefix, and never again once the admin has touched the
// checkbox, so a deliberate un-tick survives the next keystroke.
// eslint-disable-next-line react-refresh/only-export-components -- pure helper co-located with the dialog so the test can import it
export function shouldAutoCheckBrs(name: string, userTouchedBrs: boolean): boolean {
    if (userTouchedBrs) return false;
    return /^brs/i.test(name.trim());
}

export function CultivarDialog({ open, onClose, onSubmit, cultivar }: Props) {
    const { t } = useLanguage();
    const { species } = useCultivars();
    const isEdit = !!cultivar;
    const [name, setName] = useState("");
    const [isBrs, setIsBrs] = useState(false);
    const [userTouchedBrs, setUserTouchedBrs] = useState(false);
    const [speciesValue, setSpeciesValue] = useState("");
    // Only a touched field is submitted: "" is an explicit clear to the API, while an
    // omitted field stores NULL or leaves the column unchanged.
    const [speciesTouched, setSpeciesTouched] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    // Grouped by the API's stated genus, matching app/'s cultivar select —
    // 19 flat binomials is a scroll, 8 genus groups is a scan.
    const speciesGroups = useMemo(() => {
        const byGenus = new Map<string, { label: string; value: string }[]>();
        for (const s of species) {
            const bucket = byGenus.get(s.genus) ?? [];
            bucket.push({ label: s.label, value: s.value });
            byGenus.set(s.genus, bucket);
        }
        return Array.from(byGenus, ([label, options]) => ({ label, options }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [species]);

    useEffect(() => {
        if (cultivar) {
            setName(cultivar.name);
            setIsBrs(cultivar.is_brs);
            setSpeciesValue(cultivar.species ?? "");
        } else {
            setName("");
            setIsBrs(false);
            setSpeciesValue("");
        }
        setUserTouchedBrs(false);
        setSpeciesTouched(false);
    }, [cultivar, open]);

    const handleNameChange = (value: string) => {
        setName(value);
        // A stored flag is the admin's decision; the name prefix only seeds a new row.
        if (!isEdit && !userTouchedBrs) {
            setIsBrs(shouldAutoCheckBrs(value, userTouchedBrs));
        }
    };

    const handleBrsChange = (checked: boolean) => {
        setIsBrs(checked);
        setUserTouchedBrs(true);
    };

    const handleSpeciesChange = (value: string) => {
        setSpeciesValue(value);
        setSpeciesTouched(true);
    };

    const handleSubmit = async () => {
        setIsLoading(true);
        try {
            const data: CultivarSubmitData = { name, is_brs: isBrs };
            if (speciesTouched) data.species = speciesValue;
            await onSubmit(data);
            onClose();
        } catch {
            // The table has already toasted; the dialog stays open so the input survives.
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog.Root open={open} onOpenChange={({ open }) => !open && onClose()}>
            <Portal>
                <Dialog.Positioner overflowY="auto" alignItems="flex-start" py={4}>
                    <Dialog.Backdrop />
                    <Dialog.Content borderRadius="surface" p={2} my="auto" maxH="calc(100dvh - 2rem)" overflowY="auto">
                        <Dialog.Header>
                            <Dialog.Title>{isEdit ? t('cultivarsDialog.editTitle') : t('cultivarsDialog.addTitle')}</Dialog.Title>
                        </Dialog.Header>
                        <Dialog.Body>
                            <Stack gap={4}>
                                <FormField label={t('cultivarsDialog.nameLabel')}>
                                    <Input
                                        value={name}
                                        onChange={(e) => handleNameChange(e.target.value)}
                                        placeholder={t('cultivarsDialog.namePlaceholder')}
                                    />
                                </FormField>
                                <FormField label={t('cultivars.speciesLabel')}>
                                    <AppCombobox
                                        label={t('cultivars.speciesLabel')}
                                        placeholder={t('cultivarsDetails.selectPlaceholder')}
                                        emptyOptionLabel={t('cultivarsDetails.selectPlaceholder')}
                                        value={speciesValue}
                                        onValueChange={handleSpeciesChange}
                                        groups={speciesGroups}
                                        noMatchText={t('cultivars.speciesNoMatch')}
                                    />
                                </FormField>
                                <Field.Root>
                                    <HStack align="center" gap={1}>
                                        <Checkbox.Root
                                            checked={isBrs}
                                            onCheckedChange={(e) => handleBrsChange(e.checked === true)}
                                        >
                                            <Checkbox.HiddenInput />
                                            <Checkbox.Control
                                                borderColor="border"
                                                _checked={{
                                                    bg: "primary",
                                                    borderColor: "primary",
                                                    color: "onPrimary",
                                                }}
                                            />
                                            <Checkbox.Label textStyle="body" color="text">
                                                {t('cultivarsDialog.isBrsLabel')}
                                            </Checkbox.Label>
                                        </Checkbox.Root>
                                        <ToggleTip
                                            content={t('cultivarsDialog.isBrsInfoTooltip')}
                                            contentProps={{
                                                maxW: "260px",
                                                textAlign: "center"
                                            }}
                                        >
                                            <Button
                                                size="xs"
                                                variant="ghost"
                                                color="muted"
                                                aria-label={t('cultivarsDialog.isBrsInfoAriaLabel')}
                                                _hover={{ bg: "border" }}
                                                _open={{ bg: "border" }}
                                            >
                                                <MdInfoOutline />
                                            </Button>
                                        </ToggleTip>
                                    </HStack>
                                    {isBrs && shouldAutoCheckBrs(name, userTouchedBrs) && (
                                        <Text textStyle="bodySm" color="muted" mt={1}>
                                            {t('cultivarsDialog.isBrsAutoDetected')}
                                        </Text>
                                    )}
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
                                color="onPrimary"
                                _hover={{ bg: "primaryHover" }}
                                onClick={handleSubmit}
                                loading={isLoading}
                            >
                                {isEdit ? t('cultivarsDialog.saveButton') : t('cultivarsDialog.addConfirmButton')}
                            </Button>
                        </Dialog.Footer>
                        <Dialog.CloseTrigger asChild>
                            <CloseButton size="sm" variant="ghost" aria-label={t('common.close')}
                                disabled={isLoading} />
                        </Dialog.CloseTrigger>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
