import { lazy, Suspense } from "react"
import { Flex, Spinner } from "@chakra-ui/react"
import { Routes, Route, Navigate, useLocation } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { AppShell, PageContainer } from "@/components/layout"
import { useWarmReportLogos } from "@/features/calculator/hooks/useWarmReportLogos"
import { ProtectedRoute, GuestRoute, SignIn, useAuth } from "@/features/auth"
import { FooterEntriesProvider } from "@/features/footer"
import { useUsagePing } from "@/features/usage"
import { useLegalAcceptance, useLegalAcceptanceSync, AcceptTerms, TermsUpdateDialog } from "@/features/legal"
import { SPVCalculator } from "@/features/calculator"
import { ComparisonPage } from "@/features/calculator/components/ComparisonPage"
import { CultivarList } from "@/features/cultivars/components/CultivarList"
import { scrollPageToTop } from "@/utils/dom"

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

function Layout({ accepted }: { accepted: boolean }) {
    const location = useLocation();
    useWarmReportLogos();
    useUsagePing(accepted);

    // Inside the protected route: entry logos resolve only for a signed-in brand.
    return (
        <FooterEntriesProvider>
        <AppShell>
            <PageContainer>
                {/* M3 fade-through between destinations: the outgoing page leaves
                    before the incoming one arrives, so nothing cross-fades twice. A destination
                    opens at its top, as Android's bar does; the gap between pages hides the jump. */}
                <AnimatePresence mode="wait" initial={false} onExitComplete={() => scrollPageToTop('auto')}>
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
    const { accepted, isUpdate, accept } = useLegalAcceptance();
    const { isAuthenticated } = useAuth();
    // Here, not in ProtectedRoute: with the update dialog the app mounts before acceptance,
    // and the proof must not be posted until the person agrees.
    useLegalAcceptanceSync(isAuthenticated && accepted);
    const location = useLocation();
    const isLegalRoute = location.pathname.startsWith("/legal/");

    if (!accepted && !isUpdate && !isLegalRoute) {
        return <AcceptTerms onAccept={accept} />;
    }

    return (
        <Suspense fallback={<RouteFallback />}>
            {/* Off on /legal so the documents it links can be read; back returns to it. */}
            {!accepted && !isLegalRoute && <TermsUpdateDialog onAccept={accept} />}
            <Routes>
                <Route path="/legal/:document" element={<LegalPage />} />

                <Route element={<GuestRoute />}>
                    <Route path="/sign-in" element={<SignIn />} />
                </Route>

                <Route element={<ProtectedRoute />}>
                    <Route path="/*" element={<Layout accepted={accepted} />} />
                </Route>
            </Routes>
        </Suspense>
    )
}

export default App
