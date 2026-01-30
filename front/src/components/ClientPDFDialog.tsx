import { useState } from 'react';
import {
    Button,
    IconButton,
    Dialog,
    Input,
    Stack,
    Field,
    Portal,
    Text,
    useBreakpointValue
} from '@chakra-ui/react';
import { LuFileDown } from "react-icons/lu"
import { FaIdCard } from "react-icons/fa";
import { toaster } from '@/components/ui/toaster';

export default function ClientPdfDialog({ onGeneratePdf, disabled = false }: {
    onGeneratePdf: (data: { clientName: string; farmName: string }) => Promise<void>;
    disabled?: boolean;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [clientName, setClientName] = useState('');
    const [farmName, setFarmName] = useState('');

    const isMobile = useBreakpointValue({ base: true, md: false })

    const handleGenerate = async () => {
        await onGeneratePdf({ clientName, farmName });

        setIsOpen(false);
        setClientName('');
        setFarmName('');

        toaster.create({
            title: "PDF gerado com sucesso.",
            type: "success",
            duration: 4000,
            closable: true,
        })
    };

    return (
        <>
            {isMobile ? (
                <IconButton
                    aria-label="Gerar PDF"
                    size="md"
                    variant="ghost"
                    color="pasture.700"
                    disabled={disabled}
                    onClick={() => setIsOpen(true)}
                >
                    <LuFileDown />
                </IconButton>
            ) : (
                <Button
                    size="md"
                    variant="solid"
                    color="pasture.700"
                    disabled={disabled}
                    onClick={() => setIsOpen(true)}
                >
                    <LuFileDown />
                    Gerar PDF
                </Button>
            )}

            <Dialog.Root open={isOpen} onOpenChange={(e) => setIsOpen(e.open)}>
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content>
                            <Dialog.Header display="flex" alignItems="center" gap={2}>
                                <FaIdCard />
                                <Text>Dados do Cliente</Text>
                            </Dialog.Header>
                            <Dialog.CloseTrigger />
                            <Dialog.Body>
                                <Stack gap={4}>
                                    <Field.Root required>
                                        <Field.Label>Nome do Cliente</Field.Label>
                                        <Input
                                            placeholder="Opcional"
                                            value={clientName}
                                            onChange={(e) => setClientName(e.target.value)}
                                        />
                                    </Field.Root>
                                    <Field.Root required>
                                        <Field.Label>Nome da Fazenda</Field.Label>
                                        <Input
                                            placeholder="Opcional"
                                            value={farmName}
                                            onChange={(e) => setFarmName(e.target.value)}
                                        />
                                    </Field.Root>
                                </Stack>
                            </Dialog.Body>

                            <Dialog.Footer>
                                <Button color="danger" mr={3} onClick={() => setIsOpen(false)}>
                                    Cancelar
                                </Button>
                                <Button
                                    color="primary"
                                    onClick={handleGenerate}
                                >
                                    Gerar PDF
                                </Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root >
        </>
    );
}
