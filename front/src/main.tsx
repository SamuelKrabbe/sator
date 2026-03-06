import { Provider } from "@/components/ui/provider"
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { EventsProvider } from "@/components/EventsProvider";
import { CultivarsProvider } from "@/components/CultivarsProvider";
import { CultivarDetailsProvider } from "@/components/CultivarDetailsProvider";
import { Toaster } from "@/components/ui/toaster"
// import './index.css'

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <EventsProvider>
            <CultivarsProvider>
                <CultivarDetailsProvider>
                    <Provider>
                        <App />
                        <Analytics />
                        <SpeedInsights />
                        <Toaster />
                    </Provider>
                </CultivarDetailsProvider>
            </CultivarsProvider>
        </EventsProvider>
    </StrictMode>,
)
