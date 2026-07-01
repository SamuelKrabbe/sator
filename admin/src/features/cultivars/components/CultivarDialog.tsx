import {
    Dialog,
    Button,
    Input,
    Stack,
    Field,
} from "@chakra-ui/react";
import { useState, useEffect } from "react";
import type { CultivarResponse } from "@/features/cultivars/types";

interface Props {
    open: boolean;
    onClose: () => void;
    onSubmit: (data: { name: string; pms_podium: string; pms_golden: string }) => Promise<void>;
    cultivar?: CultivarResponse | null; // if provided, it's edit mode
}

export function CultivarDialog({ open, onClose, onSubmit, cultivar }: Props) {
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
                        <Dialog.Title>{isEdit ? "Editar cultivar" : "Adicionar cultivar"}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body>
                        <Stack gap={4}>
                            <Field.Root>
                                <Field.Label>Nome</Field.Label>
                                <Input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Nome da cultivar"
                                />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>PMS Podium</Field.Label>
                                <Input
                                    value={pmsPodium}
                                    onChange={(e) => setPmsPodium(e.target.value)}
                                    placeholder="PMS Podium"
                                />
                            </Field.Root>
                            <Field.Root>
                                <Field.Label>PMS Golden</Field.Label>
                                <Input
                                    value={pmsGolden}
                                    onChange={(e) => setPmsGolden(e.target.value)}
                                    placeholder="PMS Golden"
                                />
                            </Field.Root>
                        </Stack>
                    </Dialog.Body>
                    <Dialog.Footer gap={3}>
                        <Button
                            variant="ghost"
                            color="gray.600"
                            _hover={{ bg: "gray.100", color: "gray.800" }}
                            onClick={onClose}
                            disabled={isLoading}
                        >
                            Cancelar
                        </Button>
                        <Button
                            bg="pasture.500"
                            color="white"
                            _hover={{ bg: "primaryHover" }}
                            onClick={handleSubmit}
                            loading={isLoading}
                        >
                            {isEdit ? "Salvar" : "Adicionar"}
                        </Button>
                    </Dialog.Footer>
                    <Dialog.CloseTrigger />
                </Dialog.Content>
            </Dialog.Positioner>
        </Dialog.Root>
    );
}
