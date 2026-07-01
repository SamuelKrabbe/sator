import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider, Toaster } from '@/components/ui'
import { AuthProvider } from "@/features/auth/context";
import { EventsProvider } from "@/lib/events";
import App from './App.tsx'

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
