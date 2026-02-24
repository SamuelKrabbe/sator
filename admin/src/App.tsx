// App.tsx
import { Routes, Route } from 'react-router-dom'
import { Flex } from '@chakra-ui/react'
import Sidebar from '@/components/Sidebar'
import Dashboard from '@/components/Dashboard'
import CultivarsTable from '@/components/CultivarsTable'
import SignIn from '@/components/SignIn'
import SignUp from '@/components/SignUp'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { GuestRoute } from '@/components/GuestRoute'

function Layout() {
    return (
        <Flex minH="100vh">
            <Sidebar />
            <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/cultivars" element={<CultivarsTable />} />
            </Routes>
        </Flex>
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
