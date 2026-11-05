import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Box, Flex, SkipNavLink } from '@chakra-ui/react';
import { Sidebar, MobileNav, Header, PageHeaderProvider } from '@/components/layout';
import { ProtectedRoute, GuestRoute, SignIn, AcceptInvitePage, ForgotPasswordPage, ResetPasswordPage, ProfilePage, PromotionNotifier, useAuth } from '@/features/auth'
import { CultivarPage, CultivarsTable } from '@/features/cultivars'
import { UsersTable } from '@/features/users'
import { PartnersList, PartnerPage, BrandsList, BrandPage, CodesList } from '@/features/partners'
import { StandardsPage } from '@/features/standards'
import { FooterPage } from '@/features/footer'
import { AcceptTerms, TermsUpdateDialog, useLegalAcceptance, useLegalAcceptanceSync } from '@/features/legal';
import { LoadingSpinner } from '@/components/common';
import { FAB_SIZE, MOBILE_NAV_TOTAL_HEIGHT } from '@/constants/layout';
import { useLanguage } from '@/i18n';

const MAIN_CONTENT_ID = 'main-content'

// Lazy para os seis .md legais e o pipeline de markdown só carregarem em /legal. Por caminho:
// o barrel de legal não o reexporta mais.
const LegalPage = lazy(() =>
    import('@/features/legal/components/LegalPage').then(m => ({ default: m.LegalPage })))

// Lazy e por caminho: o gráfico e as tabelas de relatório só carregam em /reports.
const NegotiationsReportPage = lazy(() =>
    import('@/features/reports/components/NegotiationsReportPage').then(m => ({ default: m.NegotiationsReportPage })))
const UsageReportPage = lazy(() =>
    import('@/features/reports/components/UsageReportPage').then(m => ({ default: m.UsageReportPage })))
const NegotiationDetailPage = lazy(() =>
    import('@/features/reports/components/NegotiationDetailPage').then(m => ({ default: m.NegotiationDetailPage })))

function Layout() {
    const { t } = useLanguage();
    return (
        <PageHeaderProvider>
            <Flex direction="column" h="100vh" overflow="hidden">
                {/* Antes do header: a sidebar e a app bar somam uma dúzia de paradas de Tab. */}
                <SkipNavLink
                    id={MAIN_CONTENT_ID}
                    bg="primaryContainer"
                    color="onPrimaryContainer"
                    textStyle="label"
                    borderRadius="control"
                    px={4}
                    py={3}
                    zIndex="skipNav"
                    boxShadow="popover"
                    // Um link de fragmento puro cria uma entrada no histórico que o Voltar teria de desfazer.
                    onClick={(e) => {
                        e.preventDefault();
                        document.getElementById(MAIN_CONTENT_ID)?.focus();
                    }}
                >
                    {t('common.skipToContent')}
                </SkipNavLink>
                <PromotionNotifier />
                <Header />
                <Flex flex="1" minH={0} flexDirection={{ base: 'column', lg: 'row' }}>
                    <Box display={{ base: 'none', lg: 'block' }}>
                        <Sidebar />
                    </Box>

                    <Box
                        as="main"
                        id={MAIN_CONTENT_ID}
                        tabIndex={-1}
                        outline="none"
                        flex="1"
                        overflow="auto"
                        p={{ base: 4, md: 8 }}
                        // A barra existe até lg, então a folga também; abaixo de md o FAB de criar também flutua
                        // sobre o conteúdo.
                        pb={{
                            base: `calc(${MOBILE_NAV_TOTAL_HEIGHT} + ${FAB_SIZE} + 2rem)`,
                            md: `calc(${MOBILE_NAV_TOTAL_HEIGHT} + 1rem)`,
                            lg: 8,
                        }}
                    >
                        <Routes>
                            <Route path="/" element={<Navigate to="/partners" replace />} />
                            <Route path="/partners" element={<PartnersList />} />
                            <Route path="/partners/:id" element={<PartnerPage />} />
                            <Route path="/brands" element={<BrandsList />} />
                            <Route path="/brands/:id" element={<BrandPage />} />
                            <Route path="/codes" element={<CodesList />} />
                            <Route path="/standards" element={<StandardsPage />} />
                            <Route path="/cultivars" element={<CultivarsTable />} />
                            <Route path="/cultivars/:id" element={<CultivarPage />} />
                            <Route path="/users" element={<UsersTable />} />
                            <Route path="/footer" element={<FooterPage />} />
                            <Route path="/reports/negotiations" element={<Suspense fallback={<LoadingSpinner />}><NegotiationsReportPage /></Suspense>} />
<Route path="/reports/negotiations/:id" element={<Suspense fallback={<LoadingSpinner />}><NegotiationDetailPage /></Suspense>} />
                            <Route path="/reports/usage" element={<Suspense fallback={<LoadingSpinner />}><UsageReportPage /></Suspense>} />
<Route path="/profile" element={<ProfilePage />} />
                        </Routes>
                    </Box>

                    <MobileNav />
                </Flex>
            </Flex>
        </PageHeaderProvider>
    );
}

function App() {
    const { accepted, isUpdate, accept } = useLegalAcceptance();
    const { isAuthenticated } = useAuth();
    // Aqui, não no ProtectedRoute: com o diálogo de atualização o app monta antes do aceite, e a
    // prova não pode ser enviada antes de a pessoa concordar.
    useLegalAcceptanceSync(isAuthenticated && accepted);
    const location = useLocation();
    const isLegalRoute = location.pathname.startsWith("/legal/");

    if (!accepted && !isUpdate && !isLegalRoute) {
        return <AcceptTerms onAccept={accept} />;
    }

    return (
        <>
        {/* Desligado em /legal para os documentos linkados poderem ser lidos; voltar retorna a ele. */}
        {!accepted && !isLegalRoute && <TermsUpdateDialog onAccept={accept} />}
        <Routes>
            <Route
                path="/legal/:document"
                element={<Suspense fallback={<LoadingSpinner />}><LegalPage /></Suspense>}
            />

            <Route element={<GuestRoute />}>
                <Route path="/sign-in" element={<SignIn />} />
                <Route path="/accept-invite" element={<AcceptInvitePage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            <Route element={<ProtectedRoute />}>
                <Route path="/*" element={<Layout />} />
            </Route>
        </Routes>
        </>
    )
}

export default App
