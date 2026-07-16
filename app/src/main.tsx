import App from './App.tsx'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { Provider, Toaster } from "@/components/ui"
import { EventsProvider } from "@/features/events";
import { CultivarsProvider, CultivarDetailsProvider } from "@/features/cultivars";
import { AuthProvider } from '@/features/auth/index.ts'
// import './index.css'

createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider>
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
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
)
