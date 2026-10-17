import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Box, Flex } from '@chakra-ui/react';
import { Sidebar, MobileNav, Header, PageHeaderProvider } from '@/components/layout';
import { ProtectedRoute, GuestRoute, SignIn, AcceptInvitePage, ForgotPasswordPage, ResetPasswordPage, ProfilePage, PromotionNotifier } from '@/features/auth'
import { CultivarPage, CultivarsTable } from '@/features/cultivars'
import { UsersTable } from '@/features/users'
import { PartnersList, PartnerPage, BrandsList, BrandPage, CodesList } from '@/features/partners'
import { StandardsPage } from '@/features/standards'
import { FooterPage } from '@/features/footer'
import { AcceptTerms, LegalPage, useLegalAcceptance } from '@/features/legal';
import { FAB_SIZE, MOBILE_NAV_TOTAL_HEIGHT } from '@/constants/layout';

function Layout() {
    return (
        <PageHeaderProvider>
            <Flex direction="column" h="100vh" overflow="hidden">
                <PromotionNotifier />
                <Header />
                <Flex flex="1" minH={0} flexDirection={{ base: 'column', lg: 'row' }}>
                    <Box display={{ base: 'none', lg: 'block' }}>
                        <Sidebar />
                    </Box>

                    <Box
                        flex="1"
                        overflow="auto"
                        p={{ base: 4, md: 8 }}
                        // The bar renders up to lg, so the clearance must too — at md it dropped and the
                        // bar covered the last row of every table.
                        // Below md a page's create FAB floats over the content too.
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
                <Route path="/accept-invite" element={<AcceptInvitePage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            <Route element={<ProtectedRoute />}>
                <Route path="/*" element={<Layout />} />
            </Route>
        </Routes>
    )
}

export default App
