import {
    Dialog,
    Button,
    Stack,
    Field,
    NativeSelect,
    Text,
    Box,
} from "@chakra-ui/react";
import { useState } from "react";
import type { TransferOwnershipRequest } from "@/features/system";
import { useUsers } from "@/features/users";
import { useLanguage } from "@/i18n";

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: TransferOwnershipRequest) => Promise<void>;
}

export function TransferOwnershipDialog({ open, onClose, onSubmit }: Props) {
    const [userIDToTransfer, setUserIDToTransfer] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const { users } = useUsers();
    const { t } = useLanguage();

    const handleClose = () => {
        if (isLoading) return;
        setUserIDToTransfer("");
        onClose();
    };

    const handleSubmit = async () => {
        if (!userIDToTransfer) return;
        setIsLoading(true);
        try {
            await onSubmit({
                to_id: userIDToTransfer,
            });
            setUserIDToTransfer("");
            onClose();
        } finally {
            setIsLoading(false);
        }
    };

    const isValid = userIDToTransfer !== "";

    return (
        <Dialog.Root
            open={open}
            onOpenChange={({ open }) => !open && handleClose()}
        >
            <Dialog.Positioner>
                <Dialog.Backdrop />
                <Dialog.Content borderRadius="2xl" p={2} maxW="md" w="full">
                    <Dialog.Header>
                        <Dialog.Title fontSize="lg" fontWeight="semibold">
                            {t('transferOwnershipDialog.title')}
                        </Dialog.Title>
                    </Dialog.Header>

                    <Dialog.Body pt={4}>
                        <Stack gap={5}>
                            <Box
                                bg={{ _light: "orange.50", _dark: "orange.900" }}
                                border="1px solid"
                                borderColor={{ _light: "orange.200", _dark: "orange.700" }}
                                borderRadius="lg"
                                px={4}
                                py={3}
                            >
                                <Text fontSize="sm" color={{ _light: "orange.800", _dark: "orange.200" }} fontWeight="medium">
                                    {t('transferOwnershipDialog.warningTitle')}
                                </Text>
                                <Text fontSize="sm" color={{ _light: "orange.700", _dark: "orange.300" }} mt={0.5}>
                                    {t('transferOwnershipDialog.warningBody')}
                                </Text>
                            </Box>

                            <Field.Root>
                                <Field.Label fontWeight="medium" color="text">
                                    {t('transferOwnershipDialog.newOwnerLabel')}
                                </Field.Label>
                                <NativeSelect.Root>
                                    <NativeSelect.Field
                                        value={userIDToTransfer}
                                        onChange={(e) => setUserIDToTransfer(e.target.value)}
                                    >
                                        <option value="" disabled>
                                            {t('transferOwnershipDialog.selectPlaceholder')}
                                        </option>
                                        {users.map((u) => (
                                            <option key={u.id} value={u.id}>
                                                {u.email}
                                            </option>
                                        ))}
                                    </NativeSelect.Field>
                                    <NativeSelect.Indicator />
                                </NativeSelect.Root>
                                <Field.HelperText fontSize="xs" color="muted">
                                    {t('transferOwnershipDialog.helperText')}
                                </Field.HelperText>
                            </Field.Root>
                        </Stack>
                    </Dialog.Body>

                    <Dialog.Footer gap={3} pt={2}>
                        <Button
                            variant="ghost"
                            color="muted"
                            _hover={{ bg: "border", color: "text" }}
                            onClick={handleClose}
                            disabled={isLoading}
                            flex={1}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            bg="primary"
                            color={{ _light: "white", _dark: "gray.900" }}
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                            disabled={!isValid}
                            flex={1}
                        >
                            {t('transferOwnershipDialog.confirmButton')}
                        </Button>
                    </Dialog.Footer>

                    <Dialog.CloseTrigger disabled={isLoading} />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
