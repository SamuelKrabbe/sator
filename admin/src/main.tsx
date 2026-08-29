import './styles/inter.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider, Toaster } from '@/components/ui'
import { BootHandoff } from '@/components/common'
import { registerServiceWorker } from '@/lib/pwa'
import { AuthProvider } from "@/features/auth";
import { EventsProvider } from "@/features/events";
import { CultivarsProvider } from "@/features/cultivars";
import { PartnersProvider } from "@/features/partners";
import { UsersProvider } from "@/features/users";
import { LanguageProvider } from "@/i18n";
import { MotionConfig } from 'motion/react'
import App from './App.tsx'

window.addEventListener('error', (e) => {
    console.trace(e.message);
});

window.addEventListener('error', (e) => {
    console.error(e.error?.stack || e.message);
});

// Outside React on purpose: a new build is applied while the boot screen is still
// up, and nothing about it belongs in the UI.
registerServiceWorker()

createRoot(document.getElementById('root')!).render(
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <EventsProvider>
            <CultivarsProvider>
              <PartnersProvider>
                <UsersProvider>
                  <Provider>
                    <MotionConfig reducedMotion="user">
                      <BootHandoff />
                      <App />
                      <Toaster />
                    </MotionConfig>
                  </Provider>
                </UsersProvider>
              </PartnersProvider>
            </CultivarsProvider>
          </EventsProvider>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
)
