import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
    Checkbox,
    HStack,
    Text,
    NativeSelect,
} from "@chakra-ui/react";
import { useState, useEffect } from "react";
import { LuInfo } from "react-icons/lu";
import { type CultivarResponse, useCultivars } from "@/features/cultivars";
import { ToggleTip } from "@/components/ui";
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

/**
 * Whether the BRS checkbox should be auto-ticked for the given name.
 * Matches only a `^brs` prefix (case-insensitive, ignoring leading
 * whitespace) — never fires once the admin has manually touched the
 * checkbox in the current dialog session, so a deliberate un-tick of a
 * false positive doesn't get overridden on the next keystroke.
 */
// eslint-disable-next-line react-refresh/only-export-components -- pure helper co-located with the dialog so the test can import it from here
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
    // Only an explicit touch puts `species` on the submitted payload — an
    // untouched field must be omitted (create: stores NULL; update: leaves
    // unchanged), not sent as "", which the API treats as an explicit clear.
    const [speciesTouched, setSpeciesTouched] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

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
        if (!userTouchedBrs) {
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
                                    onChange={(e) => handleNameChange(e.target.value)}
                                    placeholder={t('cultivarsDialog.namePlaceholder')}
                                />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>{t('cultivars.speciesLabel')}</Field.Label>
                                <NativeSelect.Root>
                                    <NativeSelect.Field
                                        value={speciesValue}
                                        onChange={(e) => handleSpeciesChange(e.target.value)}
                                        aria-label={t('cultivars.speciesLabel')}
                                    >
                                        <option value="">{t('cultivarsDetails.selectPlaceholder')}</option>
                                        {species.map((s) => (
                                            <option key={s.value} value={s.value}>{s.label}</option>
                                        ))}
                                    </NativeSelect.Field>
                                    <NativeSelect.Indicator />
                                </NativeSelect.Root>
                            </Field.Root>
                            <Field.Root>
                                <HStack align="center" gap={0.5}>
                                    <Checkbox.Root
                                        checked={isBrs}
                                        onCheckedChange={(e) => handleBrsChange(e.checked === true)}
                                    >
                                        <Checkbox.HiddenInput />
                                        <Checkbox.Control
                                            borderColor="border"
                                            _checked={{
                                                bg: { _light: "pasture.600", _dark: "pasture.400" },
                                                borderColor: { _light: "pasture.600", _dark: "pasture.400" },
                                                color: { _light: "white", _dark: "gray.900" },
                                            }}
                                        />
                                        <Checkbox.Label fontSize="sm" color="text">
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
                                            <LuInfo />
                                        </Button>
                                    </ToggleTip>
                                </HStack>
                                {isBrs && shouldAutoCheckBrs(name, userTouchedBrs) && (
                                    <Text fontSize="xs" color="muted" mt={1}>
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
