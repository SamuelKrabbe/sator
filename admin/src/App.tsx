import { Routes, Route } from 'react-router-dom'
import { Flex, Box } from '@chakra-ui/react'
import Sidebar from '@/components/Sidebar'
import Dashboard from '@/components/Dashboard'
import CultivarsTable from '@/components/CultivarsTable'
import SignIn from '@/components/SignIn'
import SignUp from '@/components/SignUp'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { GuestRoute } from '@/components/GuestRoute'
import { Toaster } from "@/components/ui/toaster"

function Layout() {
    return (
        <>
            <Flex minH="100vh">
                <Sidebar />
                <Box flex="1" overflow="auto">
                    <Routes>
                        <Route path="/" element={<Dashboard />} />
                        <Route path="/cultivars" element={<CultivarsTable />} />
                    </Routes>
                </Box>
            </Flex>
            <Toaster />
        </>
    )
}

function App() {
    return (
        <Routes>
            <Route element={<GuestRoute />}>
                <Route path="/sign-in" element={<SignIn />} />
                <Route path="/sign-up" element={<SignUp />} />
            </Route>

            <Route element={<ProtectedRoute />}>
                <Route path="/*" element={<Layout />} />
            </Route>
        </Routes>
    )
}

export default App
