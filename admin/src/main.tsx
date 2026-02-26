import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider } from '@/components/ui/provider'
import App from './App.tsx'
import { AuthProvider } from "@/components/AuthProvider";
import { EventsProvider } from "@/components/EventsProvider";
// import './index.css'

createRoot(document.getElementById('root')!).render(
    <EventsProvider>
        <AuthProvider>
            <BrowserRouter>
                <Provider>
                    <App />
                </Provider>
            </BrowserRouter>
        </AuthProvider>
    </EventsProvider>
)
