import { Flex, VStack, Heading, Text, IconButton, Button, useBreakpointValue } from "@chakra-ui/react"
import { LuFileDown } from "react-icons/lu"
import { generateAndDownloadPDF } from "@/utils"
import { type FormState, type Result } from "@/types/index";

type HeaderProps = {
    spvResult: Result | null;
    spvFormState: FormState | null;
};

export function Header({ spvResult, spvFormState }: HeaderProps) {
    const isMobile = useBreakpointValue({ base: true, md: false })
    const isPdfDisabled = spvResult === null

    return (
        <Flex
            as="header"
            position="sticky"
            top={0}
            zIndex={1000}
            borderBottom="1px solid"
            borderColor="gray.200"
            bg="white"
            px={{ base: 4, md: 6 }}
            h={{ base: "56px", md: "64px" }}
            align="center"
            justify="space-between"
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

            {isMobile ? (
                <IconButton
                    aria-label="Gerar PDF"
                    size="sm"
                    variant="ghost"
                    color="pasture.800"
                    disabled={isPdfDisabled}
                    onClick={() => {
                        if (spvFormState !== null) {
                            generateAndDownloadPDF(spvResult, spvFormState)
                        }
                    }}
                >
                    <LuFileDown />
                </IconButton>
            ) : (
                <Button
                    size="sm"
                    variant="solid"
                    color="pasture.800"
                    disabled={isPdfDisabled}
                    onClick={() => {
                        if (spvFormState !== null) {
                            generateAndDownloadPDF(spvResult, spvFormState)
                        }
                    }}
                >
                    <LuFileDown />
                    Gerar PDF
                </Button>
            )}
        </Flex>
    )
}
