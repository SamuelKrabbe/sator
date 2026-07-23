import App from './App.tsx'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { Provider, Toaster } from "@/components/ui"
import { EventsProvider } from "@/features/events";
import { CultivarsProvider } from "@/features/cultivars";
import { AuthProvider } from '@/features/auth/index.ts'
import { FeedbackSyncProvider } from "@/features/feedback";
import { LanguageProvider } from "@/i18n"
// import './index.css'

createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <LanguageProvider>
          <AuthProvider>
            <EventsProvider>
              <CultivarsProvider>
                <FeedbackSyncProvider>
                  <Provider>
                    <App />
                    <Analytics />
                    <SpeedInsights />
                    <Toaster />
                  </Provider>
                </FeedbackSyncProvider>
              </CultivarsProvider>
            </EventsProvider>
          </AuthProvider>
        </LanguageProvider>
      </BrowserRouter>
    </StrictMode>,
)
