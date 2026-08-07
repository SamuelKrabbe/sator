import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { AppShell } from './AppShell'
import { LanguageProvider } from '@/i18n'
import { EventsProvider } from '@/features/events'
import { AuthProvider } from '@/features/auth'
import { FeedbackSyncProvider } from '@/features/feedback'
import { system } from '@/theme'

describe('AppShell', () => {
  it('renders each landmark exactly once', () => {
    // Header pulls in FeedbackDialog and Footer calls usePartners, which calls
    // useEvents — so the real providers have to be here. Stubbing either one
    // would make this test prove nothing about composition.
    render(
      <ChakraProvider value={system}>
        <MemoryRouter>
          <LanguageProvider>
            <EventsProvider>
              <AuthProvider>
                <FeedbackSyncProvider>
                  <AppShell>
                    <p>route content</p>
                  </AppShell>
                </FeedbackSyncProvider>
              </AuthProvider>
            </EventsProvider>
          </LanguageProvider>
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(screen.getAllByRole('banner')).toHaveLength(1)
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1)
    expect(screen.getByText('route content')).toBeInTheDocument()
  })
})
