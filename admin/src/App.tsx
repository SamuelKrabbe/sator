import { Routes, Route, Navigate } from 'react-router-dom'
import { Box, Flex } from '@chakra-ui/react';
import { ProtectedRoute, GuestRoute, SignIn, AcceptInvitePage, ProfilePage } from '@/features/auth'
import { CultivarsTable } from '@/features/cultivars'
import { UsersTable } from '@/features/users'
import { PartnersGrid } from '@/features/partners'
import { Sidebar, MobileNav } from '@/components/layout';
import { LegalPage } from '@/features/legal';

function Layout() {
    return (
        <Flex minH="100vh" flexDirection={{ base: 'column', md: 'row' }}>
            <Box display={{ base: 'none', lg: 'block' }}>
                <Sidebar />
            </Box>

            <Box 
                flex="1" 
                overflow="auto" 
                p={{ base: 4, md: 8 }}
                pb={{ base: '70px', md: 8 }}
            >
                <Routes>
                    <Route path="/" element={<Navigate to="/partners" replace />} />
                    <Route path="/partners" element={<PartnersGrid />} />
                    <Route path="/cultivars" element={<CultivarsTable />} />
                    <Route path="/users" element={<UsersTable />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/legal/:document" element={<LegalPage />} />
                </Routes>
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
                <Route path="/accept-invite" element={<AcceptInvitePage />} />
            </Route>

            <Route element={<ProtectedRoute />}>
                <Route path="/*" element={<Layout />} />
            </Route>
        </Routes>
    )
}

export default App
