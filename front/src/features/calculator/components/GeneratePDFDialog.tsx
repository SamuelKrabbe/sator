import { useState, useMemo } from 'react';
import {
    Button,
    IconButton,
    Dialog,
    Input,
    Stack,
    Field,
    Portal,
    Text,
    useBreakpointValue,
    createListCollection,
    Select,
} from '@chakra-ui/react';
import { ToggleTip } from '@/components/ui/toggle-tip';
import { LuInfo, LuChevronDown } from "react-icons/lu";
import { FaRegFilePdf } from "react-icons/fa6";
import { FaIdCard } from "react-icons/fa";
import { toaster } from '@/components/ui/toaster';
import { type AreaResult, type FormState, type Result } from "@/types/index";
import { isFormValid } from "@/utils"
import { usePartners } from '@/hooks/partners';

interface ClientPdfDialogProps {
    spvResult: Result | null;
    spvFormState: FormState | null;
    spvAreaResult?: AreaResult | null;
    disabled?: boolean;
}

interface ClientData {
    clientName: string;
    farmName: string;
}

const emptyClientData: ClientData = {
    clientName: '',
    farmName: ''
};

interface WatermarkData {
    commercialPartner: string;
    seedBrand: string;
}

const emptyWatermarkData: WatermarkData = {
    commercialPartner: '',
    seedBrand: ''
};

export default function GeneratePdfDialog({
    spvResult,
    spvFormState,
    spvAreaResult = null,
    disabled = false
}: ClientPdfDialogProps) {
    const { partners } = usePartners();
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [clientData, setClientData] = useState<ClientData>(emptyClientData);
    const [watermarkData, setWatermarkData] = useState<WatermarkData>(emptyWatermarkData);

    const isMobile = useBreakpointValue({ base: true, md: false });

    const partnersCollection = useMemo(() =>
        createListCollection({
            items: (partners ?? [])
                .filter(p => p.is_active)
                .map(p => ({ label: p.name, value: p.logo_url })),
        }),
        [partners]);

    const handleInputChange = (field: keyof ClientData) => (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        setClientData(prev => ({
            ...prev,
            [field]: e.target.value
        }));
    };

    const handleWatermarkChange = (field: keyof WatermarkData) => (
        details: { value: string[] }
    ) => {
        setWatermarkData(prev => ({
            ...prev,
            [field]: details.value[0] ?? ''
        }));
    };

    const resetForm = () => {
        setClientData(emptyClientData);
        setWatermarkData(emptyWatermarkData);
        setIsOpen(false);
    };

    const handleClick = () => {
        if (!spvResult || !spvFormState) {
            toaster.create({
                title: "Faça o cálculo antes de gerar o PDF.",
                type: "error",
                duration: 3000,
                closable: true,
            });
            return;
        }

        if (!isFormValid(spvFormState)) {
            toaster.create({
                title: "Preencha todos os campos antes de gerar o PDF.",
                type: "error",
                duration: 3000,
                closable: true,
            });
            return;
        }

        setIsOpen(true);
    };

    const handleGenerate = async () => {
        if (!spvResult || !spvFormState) return;

        try {
            setIsLoading(true);

            const { generateAndDownloadPDF } = await import("@/utils/pdf");

            await generateAndDownloadPDF(
                spvResult,
                spvFormState,
                clientData,
                watermarkData,
                spvAreaResult ?? undefined,
            );

            toaster.create({
                title: "PDF gerado com sucesso",
                type: "success",
                duration: 3000,
                closable: true,
            });

            resetForm();

        } catch (error) {
            toaster.create({
                title: "Erro ao gerar PDF",
                description: "Por favor, tente novamente",
                type: "error",
                duration: 3000,
                closable: true,
            });

            console.error(error);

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
                    onClick={handleClick}
                >
                    <FaRegFilePdf />
                </IconButton>
            ) : (
                <Button
                    size="md"
                    variant="solid"
                    color="pasture.700"
                    _hover={{ bgColor: "pasture.50" }}
                    disabled={disabled}
                    onClick={handleClick}
                >
                    <FaRegFilePdf />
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
                                <Text fontWeight="semibold">
                                    Dados do Cliente
                                </Text>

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
                                            value={clientData.clientName}
                                            onChange={handleInputChange('clientName')}
                                            disabled={isLoading}
                                        />
                                        <Field.HelperText>Opcional</Field.HelperText>
                                    </Field.Root>

                                    <Field.Root>
                                        <Field.Label>Nome da Fazenda</Field.Label>
                                        <Input
                                            placeholder="Digite o nome da fazenda"
                                            value={clientData.farmName}
                                            onChange={handleInputChange('farmName')}
                                            disabled={isLoading}
                                        />
                                        <Field.HelperText>Opcional</Field.HelperText>
                                    </Field.Root>

                                    <Field.Root>
                                        <Field.Label>Parceiro comercial</Field.Label>
                                        <Select.Root
                                            collection={partnersCollection}
                                            onValueChange={handleWatermarkChange('commercialPartner')}
                                            value={watermarkData.commercialPartner ? [watermarkData.commercialPartner] : []}
                                            disabled={isLoading}
                                        >
                                            <Select.Trigger>
                                                <Select.ValueText placeholder="Selecione um parceiro" />
                                                <LuChevronDown />
                                            </Select.Trigger>
                                            <Portal>
                                                <Select.Positioner>
                                                    <Select.Content>
                                                        {partnersCollection.items.map(item => (
                                                            <Select.Item key={item.value} item={item}>
                                                                <Select.ItemText>{item.label}</Select.ItemText>
                                                                <Select.ItemIndicator />
                                                            </Select.Item>
                                                        ))}
                                                    </Select.Content>
                                                </Select.Positioner>
                                            </Portal>
                                        </Select.Root>
                                        <Field.HelperText>Opcional</Field.HelperText>
                                    </Field.Root>

                                    <Field.Root>
                                        <Field.Label>Marca da semente</Field.Label>
                                        <Select.Root
                                            collection={partnersCollection}
                                            onValueChange={handleWatermarkChange('seedBrand')}
                                            value={watermarkData.seedBrand ? [watermarkData.seedBrand] : []}
                                            disabled={isLoading}
                                        >
                                            <Select.Trigger>
                                                <Select.ValueText placeholder="Selecione uma marca" />
                                                <LuChevronDown />
                                            </Select.Trigger>
                                            <Portal>
                                                <Select.Positioner>
                                                    <Select.Content>
                                                        {partnersCollection.items.map(item => (
                                                            <Select.Item key={item.value} item={item}>
                                                                <Select.ItemText>{item.label}</Select.ItemText>
                                                                <Select.ItemIndicator />
                                                            </Select.Item>
                                                        ))}
                                                    </Select.Content>
                                                </Select.Positioner>
                                            </Portal>
                                        </Select.Root>
                                        <Field.HelperText>Opcional</Field.HelperText>
                                    </Field.Root>
                                </Stack>
                            </Dialog.Body>

                            <Dialog.Footer gap={3}>
                                <Button
                                    variant="ghost"
                                    color="danger"
                                    onClick={resetForm}
                                    disabled={isLoading}
                                >
                                    Cancelar
                                </Button>

                                <Button
                                    variant="ghost"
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
