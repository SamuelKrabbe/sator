import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLanguage } from './LanguageContext'
import { LanguageProvider } from './LanguageProvider'

function Probe() {
  const { language, setLanguage } = useLanguage()
  return (
    <button type="button" onClick={() => setLanguage('es')}>
      {language}
    </button>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

// O LanguageProvider fica acima de todo error boundary, então um throw é tela branca.
describe('LanguageProvider with blocked storage', () => {
  it('falls back to the detected language when the stored choice cannot be read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })

    render(<LanguageProvider><Probe /></LanguageProvider>)

    expect(screen.getByRole('button')).toBeInTheDocument()
    expect(warn).toHaveBeenCalled()
  })

  it('still switches language when the choice cannot be saved', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })

    render(<LanguageProvider><Probe /></LanguageProvider>)
    await userEvent.setup().click(screen.getByRole('button'))

    expect(screen.getByRole('button')).toHaveTextContent('es')
    expect(warn).toHaveBeenCalled()
  })
})
