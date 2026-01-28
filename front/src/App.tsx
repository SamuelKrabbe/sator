import { Toaster } from "@/components/ui/toaster"
import SPVCalculator from "@/components/SPVCalculator"
import SPVResultDisplay from '@/components/SPVResult'
import {
    Tabs,
    Box,
    Container,
    useBreakpointValue,
} from "@chakra-ui/react"
import { LuSprout, LuCalculator } from "react-icons/lu"
import { Header } from "@/components/Header"
import CultivarList from "@/components/CultivarList"
import type { FormState, Result } from "@/types/index"
import { useState, useRef, useEffect } from "react"

function App() {
    const isMobile = useBreakpointValue({ base: true, md: false })
    const [spvResult, setSpvResult] = useState<Result | null>(null);
    const [spvFormState, setSpvFormState] = useState<FormState | null>(null);

    const resultRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (spvResult) {
            resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
    }, [spvResult])

    return (
        <>
            <Header spvResult={spvResult} spvFormState={spvFormState} />

            <Tabs.Root defaultValue="calculator" variant={!isMobile ? "outline" : "line"}>
                {/* MAIN CONTENT */}
                <Box as="main" pb={isMobile ? "72px" : 6}>
                    <Container maxW={isMobile ? "container.sm" : "container.md"}>
                        {/* DESKTOP / TABLET TABS */}
                        {!isMobile && (
                            <Tabs.List mb={4}>
                                <Tabs.Trigger
                                    value="calculator"
                                    color="muted"
                                    _hover={{ color: "text" }}
                                    _selected={{ color: "primary" }}
                                >
                                    <LuCalculator />
                                    Calculadora
                                </Tabs.Trigger>

                                <Tabs.Trigger
                                    value="cultivars"
                                    color="muted"
                                    _hover={{ color: "text" }}
                                    _selected={{ color: "primary" }}
                                >
                                    <LuSprout />
                                    Cultivares
                                </Tabs.Trigger>
                            </Tabs.List>
                        )}

                        <Tabs.Content value="calculator">
                            <SPVCalculator
                                onResultChange={setSpvResult}
                                onFormStateChange={setSpvFormState}
                            />

                            <Box ref={resultRef} scrollMarginTop="80px">
                                {spvResult && (
                                    <SPVResultDisplay
                                        result={spvResult}
                                        method={spvFormState?.plantationMethod || "throw"}
                                    />
                                )}
                            </Box>
                        </Tabs.Content>

                        <Tabs.Content value="cultivars">
                            <CultivarList />
                        </Tabs.Content>
                    </Container>
                </Box>

                {/* MOBILE BOTTOM TABS */}
                {isMobile && (
                    <Box
                        position="fixed"
                        bottom={0}
                        left={0}
                        right={0}
                        bg="surface"
                        borderTopWidth="1px"
                        borderColor="border"
                        zIndex={10}
                    >
                        <Tabs.List justifyContent="space-around">
                            <Tabs.Trigger
                                value="calculator"
                                color="muted"
                                _hover={{ color: "text" }}
                                _selected={{ color: "primary" }}
                            >
                                <LuCalculator />
                                Calculadora
                            </Tabs.Trigger>

                            <Tabs.Trigger
                                value="cultivars"
                                color="muted"
                                _hover={{ color: "text" }}
                                _selected={{ color: "primary" }}
                            >
                                <LuSprout />
                                Cultivares
                            </Tabs.Trigger>
                        </Tabs.List>
                    </Box>
                )}
            </Tabs.Root>

            <Toaster />
        </>
    )
}

export default App
