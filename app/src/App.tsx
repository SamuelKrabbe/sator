import { Box, Container, Flex } from "@chakra-ui/react"
import { Routes, Route, Navigate, useLocation } from "react-router-dom"
import { Header, DesktopNav, MobileNav, Footer } from "@/components/layout"
import { ProtectedRoute, GuestRoute, SignIn, ProfilePage } from "@/features/auth"
import { LegalPage, useLegalAcceptance, AcceptTerms } from "@/features/legal"
import { SPVCalculator, ComparisonPage } from "@/features/calculator"
import { CultivarList } from "@/features/cultivars"

function Layout() {
    return (
        <Flex
            direction="column"
            minH="100vh"
            pt="env(safe-area-inset-top)"
            pb="env(safe-area-inset-bottom)"
        >
            <Header />

            <DesktopNav />

            <Box as="main" flex="1" pb={{ base: "70px", lg: 7 }}>
                <Container
                    maxW="8xl"
                    marginInline="auto"
                    px={{ base: 4, md: 6, xl: 8 }}
                    pt={4}
                >
                  <Routes>
                      <Route path="/" element={
                          <SPVCalculator />
                      } />
                      <Route path="/cultivars" element={<CultivarList />} />
                      <Route path="/comparison" element={<ComparisonPage />} />
                      <Route path="/profile" element={<ProfilePage />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Container>
            </Box>

            <Footer />

            <MobileNav />
        </Flex>
    );
}

function App() {
    const { accepted, accept } = useLegalAcceptance();
    const location = useLocation();
    const isLegalRoute = location.pathname.startsWith("/legal/");

    if (!accepted && !isLegalRoute) {
        return <AcceptTerms onAccept={accept} />;
    }

    return (
        <Routes>
            <Route path="/legal/:document" element={<LegalPage />} />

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
