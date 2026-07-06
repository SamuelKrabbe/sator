import { Flex, VStack, Heading, Text, HStack } from "@chakra-ui/react"
import { lazy, Suspense } from "react"
import { ToggleTip } from '@/components/ui'
import { 
  type AreaResult, 
  type FormState, 
  type Result 
} from "@/features/calculator"

const GeneratePdfDialog = lazy(() => 
  import("@/features/calculator")
  .then(module => ({ default: module.GeneratePdfDialog }))
);

const SupportDialog = lazy(() => 
  import("@/components/common")
  .then(module => ({ default: module.SupportDialog }))
);

declare const __APP_VERSION__: string

type HeaderProps = {
    spvResult: Result | null;
    spvAreaResult?: AreaResult | null;
    spvFormState: FormState | null;
};

export function Header({ spvResult, spvAreaResult, spvFormState }: HeaderProps) {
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
                    <HStack gap={2} align="center">
                        <Heading size="md" color="pasture.800" lineHeight="shorter">
                            Calculadora SPV
                        </Heading>
                        <Text
                            fontSize="2xs"
                            color="pasture.600"
                            bg="pasture.50"
                            border="1px solid"
                            borderColor="pasture.100"
                            borderRadius="full"
                            px={2}
                            py="1px"
                            lineHeight="taller"
                        >
                            v{__APP_VERSION__}
                        </Text>
                    </HStack>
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
                        spvAreaResult={spvAreaResult}
                    />
                </Suspense>
            </HStack>
        </Flex>
    )
}
