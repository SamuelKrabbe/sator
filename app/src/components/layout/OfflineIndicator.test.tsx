import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChakraProvider, defaultSystem } from '@chakra-ui/react'
import { LanguageProvider, LANGUAGE_STORAGE_KEY } from '@/i18n'
import { stampSync, clearSyncStamps } from '@/lib/syncStamps'
import { OfflineIndicator } from './OfflineIndicator'

const { offlineMock } = vi.hoisted(() => ({ offlineMock: vi.fn() }))

vi.mock('@/features/events', () => ({ useOffline: offlineMock }))
vi.mock('@/features/auth', () => ({ useAuth: () => ({ brand: { id: 'b1' } }) }))

function renderIndicator() {
  return render(
    <ChakraProvider value={defaultSystem}>
      <LanguageProvider>
        <OfflineIndicator />
      </LanguageProvider>
    </ChakraProvider>,
  )
}

beforeEach(() => {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pt')
  clearSyncStamps()
  offlineMock.mockReturnValue(true)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('OfflineIndicator', () => {
  it('renders nothing while online', () => {
    offlineMock.mockReturnValue(false)
    renderIndicator()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('leaves once the connection is back', async () => {
    const { rerender } = renderIndicator()
    expect(screen.getByRole('button', { name: 'Sem conexão' })).toBeInTheDocument()
    offlineMock.mockReturnValue(false)
    rerender(
      <ChakraProvider value={defaultSystem}>
        <LanguageProvider>
          <OfflineIndicator />
        </LanguageProvider>
      </ChakraProvider>,
    )
    await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument())
  })

  it('offline shows a button that explains how old the data is', async () => {
    const older = new Date(2026, 9, 14, 9, 12).getTime()
    stampSync('cultivars', 'b1', older)
    stampSync('standards', 'b1', new Date(2026, 9, 15, 18, 0).getTime())
    renderIndicator()
    await userEvent.click(screen.getByRole('button', { name: 'Sem conexão' }))
    expect(await screen.findByText(/Sem conexão\. Dados atualizados em 14\/10,? 09:12\./)).toBeInTheDocument()
  })

  it('with no stamp it only says it is offline', async () => {
    renderIndicator()
    await userEvent.click(screen.getByRole('button', { name: 'Sem conexão' }))
    expect(await screen.findByText('Sem conexão.')).toBeInTheDocument()
  })

  it("never shows another brand's data age", async () => {
    stampSync('cultivars', 'other', 1000)
    stampSync('standards', 'other', 1000)
    renderIndicator()
    await userEvent.click(screen.getByRole('button', { name: 'Sem conexão' }))
    expect(await screen.findByText('Sem conexão.')).toBeInTheDocument()
  })
})
