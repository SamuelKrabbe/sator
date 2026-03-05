import { Routes, Route } from 'react-router-dom'
import { Flex, Box } from '@chakra-ui/react'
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
// import WorkInProgress from '@/components/WorkInProgress'
// import SignUp from '@/components/SignUp'

function Layout() {
    return (
        <>
            <Flex minH="100vh">
                <Sidebar />
                <Box flex="1" overflow="auto">
                    <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/cultivars" element={<CultivarsTable />} />
                        <Route path="/users" element={<UsersTable />} />
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route path="/partners" element={<PartnersGrid />} />
                    </Routes>
                </Box>
            </Flex>
        </>
    )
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
