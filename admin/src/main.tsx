import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider } from '@/components/ui/provider'
import App from './App.tsx'
import { AuthProvider } from "@/components/AuthProvider";
import { EventsProvider } from "@/components/EventsProvider";
import { Toaster } from "@/components/ui/toaster"
// import './index.css'

window.addEventListener('error', (e) => {
    console.trace(e.message);
});

window.addEventListener('error', (e) => {
    console.error(e.error?.stack || e.message);
});

createRoot(document.getElementById('root')!).render(
    <BrowserRouter>
        <AuthProvider>
            <EventsProvider>
                <Provider>
                    <App />
                    <Toaster />
                </Provider>
            </EventsProvider>
        </AuthProvider>
    </BrowserRouter>
)
