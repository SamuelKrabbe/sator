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
import { ToggleTip } from '@/components/ui/toggle-tip';
import { LuFileDown, LuInfo } from "react-icons/lu";
import { FaIdCard } from "react-icons/fa";
import { toaster } from '@/components/ui/toaster';

interface ClientPdfDialogProps {
    onGeneratePdf: (data: { clientName: string; farmName: string }) => Promise<void>;
    disabled?: boolean;
}

interface FormData {
    clientName: string;
    farmName: string;
}

export default function ClientPdfDialog({ onGeneratePdf, disabled = false }: ClientPdfDialogProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [formData, setFormData] = useState<FormData>({
        clientName: '',
        farmName: ''
    });

    const isMobile = useBreakpointValue({ base: true, md: false });

    const handleInputChange = (field: keyof FormData) => (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        setFormData(prev => ({ ...prev, [field]: e.target.value }));
    };

    const resetForm = () => {
        setFormData({ clientName: '', farmName: '' });
        setIsOpen(false);
    };

    const handleGenerate = async () => {
        try {
            setIsLoading(true);
            await onGeneratePdf(formData);

            toaster.create({
                title: "PDF gerado com sucesso",
                type: "success",
                duration: 4000,
            });

            resetForm();
        } catch (error) {
            toaster.create({
                title: "Erro ao gerar PDF",
                description: "Por favor, tente novamente",
                type: "error",
                duration: 4000,
            });
            console.log(error)
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <>
            {isMobile ? (
                <IconButton
                    aria-label="Gerar PDF"
                    size="md"
                    variant="ghost"
                    color="pasture.700"
                    _hover={{ bgColor: "pasture.50" }}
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
                    _hover={{ bgColor: "pasture.50" }}
                    disabled={disabled}
                    onClick={() => setIsOpen(true)}
                >
                    <LuFileDown />
                    Gerar PDF
                </Button>
            )}

            <Dialog.Root
                open={isOpen}
                onOpenChange={(e) => !isLoading && setIsOpen(e.open)}
            >
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content>
                            <Dialog.Header display="flex" alignItems="center" gap={2}>
                                <FaIdCard />
                                <Text fontWeight="semibold">Dados do Cliente</Text>
                                <ToggleTip
                                    content="Estas informações serão incluídas apenas no relatório PDF gerado e não serão armazenadas."
                                    contentProps={{
                                        bg: "gray.100",
                                        px: 3,
                                        py: 2,
                                        borderRadius: "md",
                                        fontSize: "sm",
                                        maxW: "250px",
                                        textAlign: "center"
                                    }}
                                >
                                    <Button
                                        size="xs"
                                        variant="ghost"
                                        color="gray.500"
                                        aria-label="Informação"
                                        _hover={{ bgColor: "gray.100" }}
                                        _open={{ bgColor: "gray.100" }}
                                    >
                                        <LuInfo />
                                    </Button>
                                </ToggleTip>
                            </Dialog.Header>
                            <Dialog.CloseTrigger disabled={isLoading} />

                            <Dialog.Body>
                                <Stack gap={4}>
                                    <Field.Root>
                                        <Field.Label>Nome do Cliente</Field.Label>
                                        <Input
                                            placeholder="Digite o nome do cliente"
                                            value={formData.clientName}
                                            onChange={handleInputChange('clientName')}
                                            disabled={isLoading}
                                        />
                                        <Field.HelperText>Opcional</Field.HelperText>
                                    </Field.Root>

                                    <Field.Root>
                                        <Field.Label>Nome da Fazenda</Field.Label>
                                        <Input
                                            placeholder="Digite o nome da fazenda"
                                            value={formData.farmName}
                                            onChange={handleInputChange('farmName')}
                                            disabled={isLoading}
                                        />
                                        <Field.HelperText>Opcional</Field.HelperText>
                                    </Field.Root>
                                </Stack>
                            </Dialog.Body>

                            <Dialog.Footer gap={3}>
                                <Button
                                    color="danger"
                                    onClick={resetForm}
                                    disabled={isLoading}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    color="primary"
                                    onClick={handleGenerate}
                                    loading={isLoading}
                                >
                                    Gerar PDF
                                </Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                </Portal>
            </Dialog.Root>
        </>
    );
}
