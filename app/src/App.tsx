import { lazy, Suspense } from "react"
import { Flex, Spinner } from "@chakra-ui/react"
import { Routes, Route, Navigate, useLocation } from "react-router-dom"
import { AppShell, PageContainer } from "@/components/layout"
import { ProtectedRoute, GuestRoute, SignIn } from "@/features/auth"
import { useLegalAcceptance, AcceptTerms } from "@/features/legal"
import { SPVCalculator } from "@/features/calculator"
import { ComparisonPage } from "@/features/calculator/components/ComparisonPage"
import { ProfilePage } from "@/features/auth/components/ProfilePage"
import { CultivarList } from "@/features/cultivars/components/CultivarList"

// Only LegalPage is lazy, and only because it carries the markdown pipeline
// (react-markdown + remark-gfm, 12.7 KB gzip) that every other screen would
// otherwise pay for. The other three routes measured ~4 KB gzip between them
// — not worth a Suspense edge that can fail to resolve when a client running
// a stale index.html asks for a chunk hash a deploy has replaced.
//
// They are still imported by path rather than through their feature barrels:
// the barrels no longer re-export them, which is what keeps this file free to
// change its mind about any of them later.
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
        <AppShell>
            <PageContainer>
                <Routes>
                    <Route path="/" element={<SPVCalculator />} />
                    <Route path="/cultivars" element={<CultivarList />} />
                    <Route path="/comparison" element={<ComparisonPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </PageContainer>
        </AppShell>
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
