import { Routes, Route } from 'react-router-dom'
import { Box, Flex } from '@chakra-ui/react';
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { GuestRoute } from '@/components/GuestRoute'
import Sidebar from '@/components/Sidebar'
import Dashboard from '@/components/Dashboard/index'
import CultivarsTable from '@/components/CultivarsTable'
import UsersTable from '@/components/UsersTable'
import SignIn from '@/components/SignIn'
import AcceptInvitePage from '@/components/AcceptInvitePage'
import ProfilePage from '@/components/ProfilePage'
import PartnersGrid from '@/components/PartnersGrid'
import MobileNav from '@/components/MobileNav';

function Layout() {
    return (
        <Flex minH="100vh" flexDirection={{ base: 'column', md: 'row' }}>
            <Box display={{ base: 'none', md: 'block' }}>
                <Sidebar />
            </Box>

            <Box 
                flex="1" 
                overflow="auto" 
                p={{ base: 4, md: 8 }}
                pb={{ base: '70px', md: 8 }}
            >
                <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/cultivars" element={<CultivarsTable />} />
                    <Route path="/users" element={<UsersTable />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/partners" element={<PartnersGrid />} />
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
