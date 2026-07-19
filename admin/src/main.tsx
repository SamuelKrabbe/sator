import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider, Toaster } from '@/components/ui'
import { AuthProvider } from "@/features/auth";
import { EventsProvider } from "@/features/events";
import { CultivarsProvider } from "@/features/cultivars";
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
          <CultivarsProvider>
            <Provider>
              <App />
              <Toaster />
            </Provider>
          </CultivarsProvider>
        </EventsProvider>
      </AuthProvider>
    </BrowserRouter>
)
