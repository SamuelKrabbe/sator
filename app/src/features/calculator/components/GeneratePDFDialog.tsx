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
} from '@chakra-ui/react';
import { useState } from 'react';
import { LuInfo } from "react-icons/lu";
import { FaRegFilePdf } from "react-icons/fa6";
import { FaIdCard } from "react-icons/fa";
import { ToggleTip, toaster } from '@/components/ui';
import { useAuth } from '@/features/auth';
import { getPartnerByID } from "@/features/partners";
import { getImageURL } from "@/features/images";
import { 
    type AreaResult, 
    type FormState, 
    type Result,
    isFormValid
} from "@/features/calculator";

interface ClientPdfDialogProps {
    spvResult: Result | null;
    spvFormState: FormState | null;
    spvAreaResult?: AreaResult | null;
    disabled?: boolean;
}

export interface ClientData {
    clientName: string;
    farmName: string;
}

const emptyClientData: ClientData = {
    clientName: '',
    farmName: ''
};

 export interface WatermarkData {
    partnerLogoUrl: string;
    partnerBrandLogoUrl: string;
} 

export function GeneratePdfDialog({
    spvResult,
    spvFormState,
    spvAreaResult = null,
    disabled = false
}: ClientPdfDialogProps) {
    const { brand } = useAuth();
    
    const [isOpen, setIsOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [clientData, setClientData] = useState<ClientData>(emptyClientData);

    const isMobile = useBreakpointValue({ base: true, md: false });

    const handleInputChange = (field: keyof ClientData) => (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        setClientData(prev => ({
            ...prev,
            [field]: e.target.value
        }));
    };

    const resetForm = () => {
        setClientData(emptyClientData);
        setIsOpen(false);
    };

    const handleGenerate = async () => {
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

        try {
            setIsLoading(true);

            let partnerLogoUrl = '';
            if (brand?.partner_id) {
                try {
                    const partnerData = await getPartnerByID(brand.partner_id);
                    if (partnerData?.logo_image_id) {
                        partnerLogoUrl = (await getImageURL(partnerData.logo_image_id)).url;
                    }
                } catch (apiError) {
                    console.warn(
                      "Unable to retrieve partner data for the watermark:",
                      apiError
                    );
                }
            }

            let partnerBrandLogoUrl = '';
            if (brand?.logo_image_id) {
                try {
                    partnerBrandLogoUrl = (await getImageURL(brand.logo_image_id)).url;
                } catch (apiError) {
                    console.warn(
                      "Unable to retrieve brand logo for the watermark:",
                      apiError
                    );
                }
            }

            const watermarkData: WatermarkData = {
                partnerLogoUrl: partnerLogoUrl,
                partnerBrandLogoUrl: partnerBrandLogoUrl
            };

            const { generateAndDownloadPDF } = await import("@/lib/pdf");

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
                    onClick={() => setIsOpen(true)}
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
                    onClick={() => setIsOpen(true)}
                >
                    <FaRegFilePdf />
                    Gerar PDF
                </Button>
            )}

            <Dialog.Root
                scrollBehavior="inside"
                open={isOpen}
                onOpenChange={(e) => !isLoading && setIsOpen(e.open)}
            >
                <Portal>
                    <Dialog.Backdrop />
                    <Dialog.Positioner>
                        <Dialog.Content
                          maxH="85dvh"
                          my="auto"
                          overflowY="auto"
                        >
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
