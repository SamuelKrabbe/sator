import { useState } from 'react'
import { Flex } from '@chakra-ui/react'
import Sidebar, { type Page } from '@/components/Sidebar'
import Dashboard from '@/components/Dashboard'
import CultivarsTable from '@/components/CultivarsTable'

function App() {
    const [activePage, setActivePage] = useState<Page>('dashboard')

    return (
        <Flex minH="100vh">
            <Sidebar activePage={activePage} onNavigate={setActivePage} />
            {activePage === 'dashboard' && <Dashboard />}
            {activePage === 'cultivars' && <CultivarsTable />}
        </Flex>
    )
}

export default App
