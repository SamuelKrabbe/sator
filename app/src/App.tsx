import { lazy, Suspense } from "react"
import { Box, Container, Flex, Spinner } from "@chakra-ui/react"
import { Routes, Route, Navigate, useLocation } from "react-router-dom"
import { Header, DesktopNav, MobileNav, Footer } from "@/components/layout"
import { ProtectedRoute, GuestRoute, SignIn } from "@/features/auth"
import { useLegalAcceptance, AcceptTerms } from "@/features/legal"
import { SPVCalculator } from "@/features/calculator"

// Imported by path, never through a feature barrel: eager code imports those
// barrels, so a route re-exported from one stays in the entry chunk and the
// split never happens. SPVCalculator and SignIn stay eager — they are the two
// screens a session actually starts on.
const CultivarList = lazy(() =>
    import("@/features/cultivars/components/CultivarList").then(m => ({ default: m.CultivarList })))
const ComparisonPage = lazy(() =>
    import("@/features/calculator/components/ComparisonPage").then(m => ({ default: m.ComparisonPage })))
const ProfilePage = lazy(() =>
    import("@/features/auth/components/ProfilePage").then(m => ({ default: m.ProfilePage })))
const LegalPage = lazy(() =>
    import("@/features/legal/components/LegalPage").then(m => ({ default: m.LegalPage })))

function RouteFallback() {
    return (
        <Flex justify="center" align="center" minH="50dvh">
            <Spinner size="lg" color="muted" />
        </Flex>
    )
}

function Layout() {
    return (
        <Flex direction="column" minH="100dvh">
            <Header />

            <DesktopNav />

            <Box as="main" flex="1" pb={{ base: 4, lg: 7 }}>
                <Container
                    maxW="8xl"
                    marginInline="auto"
                    px={{ base: 4, md: 6, xl: 8 }}
                    pt={4}
                >
                  <Suspense fallback={<RouteFallback />}>
                      <Routes>
                          <Route path="/" element={
                              <SPVCalculator />
                          } />
                          <Route path="/cultivars" element={<CultivarList />} />
                          <Route path="/comparison" element={<ComparisonPage />} />
                          <Route path="/profile" element={<ProfilePage />} />
                          <Route path="*" element={<Navigate to="/" replace />} />
                      </Routes>
                  </Suspense>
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
        <Suspense fallback={<RouteFallback />}>
            <Routes>
                <Route path="/legal/:document" element={<LegalPage />} />

                <Route element={<GuestRoute />}>
                    <Route path="/sign-in" element={<SignIn />} />
                </Route>

                <Route element={<ProtectedRoute />}>
                    <Route path="/*" element={<Layout />} />
                </Route>
            </Routes>
        </Suspense>
    )
}

export default App
