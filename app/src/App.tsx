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

// Só a LegalPage é lazy: traz o pipeline de markdown que toda outra tela pagaria.
// Pelo caminho, porque os barrels não reexportam mais estes.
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

    // Dentro da rota protegida: logos das entradas só resolvem para uma marca logada.
    return (
        <FooterEntriesProvider>
        <AppShell>
            <PageContainer>
                {/* Fade-through do M3: a página que sai some antes de a nova chegar, sem cross-fade
                    duplo. O destino abre no topo, como na barra do Android; o intervalo esconde o salto. */}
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
    // Aqui, não no ProtectedRoute: com o diálogo de atualização o app monta antes do
    // aceite, e a prova não pode ser enviada antes de a pessoa concordar.
    useLegalAcceptanceSync(isAuthenticated && accepted);
    const location = useLocation();
    const isLegalRoute = location.pathname.startsWith("/legal/");

    if (!accepted && !isUpdate && !isLegalRoute) {
        return <AcceptTerms onAccept={accept} />;
    }

    return (
        <Suspense fallback={<RouteFallback />}>
            {/* Desligado em /legal para os documentos linkados poderem ser lidos; voltar retorna a ele. */}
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
