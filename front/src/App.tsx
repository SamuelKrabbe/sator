import {
    Tabs,
    Box,
    Container,
    Flex,
    Spinner,
} from "@chakra-ui/react"
import { LuCalculator } from "react-icons/lu"
import { MdOutlineGrass } from "react-icons/md";
import { Header } from "@/components/Header"
import type { AreaResult, FormState, Result } from "@/types/index"
import { useState, lazy, Suspense } from "react"
import { ScrollToTopButton } from "@/components/ScrollToTopButton"
import { Footer } from "@/components/Footer"

const SPVCalculator = lazy(() => import("@/components/SPVCalculator"))
const CultivarList = lazy(() => import("@/components/CultivarList"))

function App() {
    const [spvResult, setSpvResult] = useState<Result | null>(null)
    const [spvAreaResult, setSpvAreaResult] = useState<AreaResult | null>(null)
    const [spvFormState, setSpvFormState] = useState<FormState | null>(null)

    return (
        <Flex
            direction="column"
            minH="100vh"
            pt="env(safe-area-inset-top)"
            pb="env(safe-area-inset-bottom)"
        >
            <Header spvResult={spvResult} spvAreaResult={spvAreaResult} spvFormState={spvFormState} />
            <Tabs.Root
                defaultValue="calculator"
                variant="plain"
                css={{
                    "--tabs-indicator-bg": "colors.pasture.50.subtle",
                    "--tabs-indicator-shadow": "shadows.xs",
                    "--tabs-trigger-radius": "radii.full",
                }}
                flex="1"
            >
                {/* Sticky tab navigation */}
                <Box
                    position="sticky"
                    top={{ base: "64px", md: "72px" }}
                    zIndex="sticky"
                    bg="white"
                    borderBottom="1px solid"
                    borderColor="gray.100"
                    py={3}
                >
                    <Container
                        maxW={{ base: "container.sm", md: "container.md", xl: "100%" }}
                        px={{ base: 4, md: 6, xl: 8 }}
                    >
                        <Box display="flex" justifyContent="center">
                            <Tabs.List gap={2}>
                                <Tabs.Trigger
                                    value="calculator"
                                    color="muted"
                                    px={4}
                                    _selected={{
                                        color: "primary",
                                        bg: "pasture.50",
                                        border: "1px solid",
                                        borderColor: "pasture.100",
                                    }}
                                >
                                    <LuCalculator />
                                    Calculadora
                                </Tabs.Trigger>
                                <Tabs.Trigger
                                    value="cultivars"
                                    color="muted"
                                    px={4}
                                    _selected={{
                                        color: "primary",
                                        bg: "pasture.50",
                                        border: "1px solid",
                                        borderColor: "pasture.100",
                                    }}
                                >
                                    <MdOutlineGrass />
                                    Cultivares
                                </Tabs.Trigger>
                            </Tabs.List>
                        </Box>
                    </Container>
                </Box>

                {/* Content area */}
                <Box as="main" pb={7}>
                    <Container
                        maxW={{ base: "container.sm", md: "container.md", xl: "100%" }}
                        px={{ base: 4, md: 6, xl: 8 }}
                    >
                        <Suspense fallback={
                            <Box display="flex" justifyContent="center" py={16}>
                                <Spinner color="pasture.500" />
                            </Box>
                        }>
                            <Tabs.Content value="calculator">
                                <SPVCalculator
                                    onResultChange={setSpvResult}
                                    onAreaResultChange={setSpvAreaResult}
                                    onFormStateChange={setSpvFormState}
                                />
                            </Tabs.Content>
                            <Tabs.Content value="cultivars">
                                <CultivarList />
                            </Tabs.Content>
                        </Suspense>
                    </Container>
                </Box>
            </Tabs.Root>
            <ScrollToTopButton />
            <Footer />
        </Flex>
    )
}

export default App
