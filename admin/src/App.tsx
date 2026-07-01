import { Routes, Route } from 'react-router-dom'
import { Box, Flex } from '@chakra-ui/react';
import { ProtectedRoute, GuestRoute, SignIn, AcceptInvitePage, ProfilePage } from '@/features/auth/components'
import { CultivarsTable } from '@/features/cultivars/components'
import { UsersTable } from '@/features/users/components'
import { PartnersGrid } from '@/features/partners/components'
import { Sidebar, MobileNav } from '@/components/layout';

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
                    <Route path="/partners" element={<PartnersGrid />} />
                    <Route path="/cultivars" element={<CultivarsTable />} />
                    <Route path="/users" element={<UsersTable />} />
                    <Route path="/profile" element={<ProfilePage />} />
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
