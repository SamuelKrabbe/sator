import { Flex, VStack, Heading, Text, HStack } from "@chakra-ui/react"
import { type FormState, type Result } from "@/types/index"
import { lazy, Suspense } from "react"
import { ToggleTip } from '@/components/ui/toggle-tip'

const GeneratePdfDialog = lazy(() => import("@/components/GeneratePDFDialog"))
const SupportDialog = lazy(() => import("@/components/SupportDialog"))

type HeaderProps = {
    spvResult: Result | null;
    spvFormState: FormState | null;
};

export function Header({ spvResult, spvFormState }: HeaderProps) {
    return (
        <Flex
            as="header"
            position="sticky"
            top={0}
            zIndex="sticky"
            borderBottom="1px solid"
            borderColor="gray.200"
            bg="white"
            px={{ base: 4, md: 6 }}
            h={{ base: "64px", md: "72px" }}
            align="center"
            justify="space-between"
        >
            <ToggleTip
                content="Calculadora de Sementes Forrageiras Puras e Viáveis"
                contentProps={{
                    bg: "gray.100",
                    px: 3,
                    py: 3,
                    borderRadius: "md",
                    fontSize: "sm",
                    maxW: "280px",
                    textAlign: "center"
                }}
            >
                <VStack align="start" gap={0}>
                    <Heading size="md" color="pasture.800" lineHeight="shorter">
                        Calculadora SPV
                    </Heading>
                    <Text fontSize="xs" color="pasture.600" mt="1px">
                        Análise de sementes puras e viáveis
                    </Text>
                </VStack>
            </ToggleTip>
            <HStack gap={2}>
                <Suspense fallback={null}>
                    <SupportDialog />
                    <GeneratePdfDialog
                        spvResult={spvResult}
                        spvFormState={spvFormState}
                    />
                </Suspense>
            </HStack>
        </Flex>
    )
}
