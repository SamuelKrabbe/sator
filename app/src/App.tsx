import { lazy, Suspense } from "react"
import { Flex, Spinner } from "@chakra-ui/react"
import { Routes, Route, Navigate, useLocation } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { AppShell, PageContainer } from "@/components/layout"
import { useWarmReportLogos } from "@/features/calculator/hooks/useWarmReportLogos"
import { ProtectedRoute, GuestRoute, SignIn } from "@/features/auth"
import { FooterEntriesProvider } from "@/features/footer"
import { useUsagePing } from "@/features/usage"
import { useLegalAcceptance, AcceptTerms } from "@/features/legal"
import { SPVCalculator } from "@/features/calculator"
import { ComparisonPage } from "@/features/calculator/components/ComparisonPage"
import { CultivarList } from "@/features/cultivars/components/CultivarList"

// Only LegalPage is lazy: it carries the markdown pipeline every other screen would
// otherwise pay for. By path, since the barrels no longer re-export these.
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
    const location = useLocation();
    useWarmReportLogos();
    useUsagePing();

    // Inside the protected route: entry logos resolve only for a signed-in brand.
    return (
        <FooterEntriesProvider>
        <AppShell>
            <PageContainer>
                {/* M3 fade-through between destinations: the outgoing page leaves
                    before the incoming one arrives, so nothing cross-fades twice. */}
                <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                        key={location.pathname}
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{
                            opacity: { duration: 0.15, ease: 'easeOut' },
                            scale: { duration: 0.21, ease: [0.05, 0.7, 0.1, 1] },
                        }}
                    >
                        <Routes location={location}>
                            <Route path="/" element={<SPVCalculator />} />
                            <Route path="/cultivars" element={<CultivarList />} />
                            <Route path="/comparison" element={<ComparisonPage />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </motion.div>
                </AnimatePresence>
            </PageContainer>
        </AppShell>
        </FooterEntriesProvider>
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
