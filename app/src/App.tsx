import { Box, Container, Flex, Spinner } from "@chakra-ui/react"
import { Routes, Route, Navigate } from "react-router-dom"
import { useState, lazy, Suspense } from "react"
import { Header, DesktopNav, MobileNav } from "@/components/layout"
import { ProtectedRoute, GuestRoute, SignIn } from "@/features/auth"
import { 
  type AreaResult, 
  type FormState, 
  type Result 
} from "@/features/calculator"

const SPVCalculator = lazy(() => 
  import("@/features/calculator")
  .then(module => ({ default: module.SPVCalculator }))
);

const CultivarList = lazy(() => 
  import("@/features/cultivars")
  .then(module => ({ default: module.CultivarList }))
);

function Layout() {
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
            <Header 
                spvResult={spvResult} 
                spvAreaResult={spvAreaResult} 
                spvFormState={spvFormState} 
            />

            <DesktopNav />

            <Box as="main" flex="1" pb={{ base: "70px", lg: 7 }}>
                <Container
                    maxW={{ base: "container.sm", md: "container.md", xl: "100%" }}
                    px={{ base: 4, md: 6, xl: 8 }}
                    pt={4}
                >

                    <Suspense fallback={
                        <Box display="flex" justifyContent="center" py={16}>
                            <Spinner color="pasture.500" />
                        </Box>
                    }>
                        <Routes>
                            <Route path="/" element={
                                <SPVCalculator
                                    onResultChange={setSpvResult}
                                    onAreaResultChange={setSpvAreaResult}
                                    onFormStateChange={setSpvFormState}
                                />
                            } />
                            <Route path="/cultivars" element={<CultivarList />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </Suspense>
                </Container>
            </Box>

            <MobileNav />
        </Flex>
    );
}

function App() {
    return (
        <Routes>
            <Route element={<GuestRoute />}>
                <Route path="/sign-in" element={<SignIn />} />
            </Route>

            <Route element={<ProtectedRoute />}>
                <Route path="/*" element={<Layout />} />
            </Route>
        </Routes>
    )
}

export default App
