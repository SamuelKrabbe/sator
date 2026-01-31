import { Flex, VStack, Heading, Text, HStack } from "@chakra-ui/react"
import { generateAndDownloadPDF } from "@/utils"
import { type FormState, type Result } from "@/types/index";
import ClientPdfDialog from "@/components/ClientPDFDialog";
import SupportDialog from "@/components/SupportDialog";
import { ToggleTip } from '@/components/ui/toggle-tip';

type HeaderProps = {
    spvResult: Result | null;
    spvFormState: FormState | null;
};

export function Header({ spvResult, spvFormState }: HeaderProps) {
    const isPdfDisabled = spvResult === null

    const handleGeneratePDF = async (clientData: { clientName: string; farmName: string }): Promise<void> => {
        if (spvFormState === null) {
            alert('Faça o cálculo antes de gerar o PDF.');
            return;
        }

        await generateAndDownloadPDF(spvResult, spvFormState, clientData);
    }

    return (
        <Flex
            as="header"
            position="sticky"
            top={0}
            zIndex={100}
            borderBottom="1px solid"
            borderColor="gray.200"
            bg="white"
            px={{ base: 4, md: 6 }}
            h={{ base: "56px", md: "64px" }}
            pt="env(safe-area-inset-top)"
            align="center"
            justify="space-between"
        >
            <ToggleTip
                content="Calculadora de Semente Puras de Viáveis"
                contentProps={{
                    bg: "gray.100",
                    px: 3,
                    py: 2,
                    borderRadius: "md",
                    fontSize: "sm",
                    maxW: "300px",
                    textAlign: "center"
                }}
            >
                <VStack align="start" gap={0}>
                    <Heading
                        size="md"
                        color="pasture.800"
                        lineHeight="shorter"
                    >
                        Calculadora SPV
                    </Heading>
                    <Text
                        fontSize="xs"
                        color="pasture.600"
                        mt="1px"
                    >
                        Análise de sementes puras e viáveis
                    </Text>
                </VStack>
            </ToggleTip>


            <HStack>
                <SupportDialog />

                <ClientPdfDialog
                    onGeneratePdf={handleGeneratePDF}
                    disabled={isPdfDisabled}
                />
            </HStack>
        </Flex>
    )
}
