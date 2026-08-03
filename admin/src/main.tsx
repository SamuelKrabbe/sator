import '@fontsource-variable/inter/wght.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider, Toaster } from '@/components/ui'
import { AuthProvider } from "@/features/auth";
import { EventsProvider } from "@/features/events";
import { CultivarsProvider } from "@/features/cultivars";
import { PartnersProvider } from "@/features/partners";
import { UsersProvider } from "@/features/users";
import { LanguageProvider } from "@/i18n";
import App from './App.tsx'

window.addEventListener('error', (e) => {
    console.trace(e.message);
});

window.addEventListener('error', (e) => {
    console.error(e.error?.stack || e.message);
});

createRoot(document.getElementById('root')!).render(
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <EventsProvider>
            <CultivarsProvider>
              <PartnersProvider>
                <UsersProvider>
                  <Provider>
                    <App />
                    <Toaster />
                  </Provider>
                </UsersProvider>
              </PartnersProvider>
            </CultivarsProvider>
          </EventsProvider>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
)
