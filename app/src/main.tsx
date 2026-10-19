import './styles/inter.css'
import App from './App.tsx'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import { MotionConfig } from 'motion/react'
import { Provider, Toaster } from "@/components/ui"
import { BootHandoff } from "@/components/common"
import { registerServiceWorker, reloadOnStaleChunk } from "@/lib/pwa"
import { AppErrorBoundary } from "@/components/common/AppErrorBoundary"
import '@/features/install/installPrompt'
import { EventsProvider } from "@/features/events";
import { CultivarsProvider } from "@/features/cultivars";
import { StandardsProvider } from "@/features/standards";
import { AuthProvider } from '@/features/auth/index.ts'
import { FeedbackSyncProvider } from "@/features/feedback";
import { NegotiationSyncProvider } from "@/features/negotiations";
import { LanguageProvider } from "@/i18n"
import { settleFirstRun } from "@/features/whatsNew"

// Outside React on purpose: a new build is applied while the boot screen is still
// up, and nothing about it belongs in the UI.
registerServiceWorker()
reloadOnStaleChunk()
// Before the terms gate: afterwards every seller looks like one who predates the changelog.
settleFirstRun()

createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <LanguageProvider>
          <EventsProvider>
            <AuthProvider>
              <StandardsProvider>
                <CultivarsProvider>
                  <FeedbackSyncProvider>
                    <NegotiationSyncProvider>
                      <Provider>
                        <MotionConfig reducedMotion="user">
                          <BootHandoff />
                          <AppErrorBoundary>
                            <App />
                          </AppErrorBoundary>
                          <Analytics />
                          <SpeedInsights />
                          <Toaster />
                        </MotionConfig>
                      </Provider>
                    </NegotiationSyncProvider>
                  </FeedbackSyncProvider>
                </CultivarsProvider>
              </StandardsProvider>
            </AuthProvider>
          </EventsProvider>
        </LanguageProvider>
      </BrowserRouter>
    </StrictMode>,
)
