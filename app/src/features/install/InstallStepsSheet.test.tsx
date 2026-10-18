import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { LANGUAGE_STORAGE_KEY } from '@/i18n'
import { InstallStepsSheet } from './InstallStepsSheet'

const { snapshot, closeIosSteps } = vi.hoisted(() => ({
  snapshot: { current: { availability: 'ios', iosStepsOpen: true } as { availability: string | null; iosStepsOpen: boolean } },
  closeIosSteps: vi.fn(),
}))

vi.mock('./useInstall', () => ({ useInstall: () => snapshot.current }))
vi.mock('./installPrompt', () => ({ closeIosSteps }))

beforeEach(() => {
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pt')
  snapshot.current = { availability: 'ios', iosStepsOpen: true }
  closeIosSteps.mockClear()
})

describe('InstallStepsSheet', () => {
  it('lists the two Safari steps in Portuguese', async () => {
    render(<InstallStepsSheet />)
    expect(await screen.findByText('Toque em Compartilhar')).toBeInTheDocument()
    expect(screen.getByText('Escolha "Adicionar à Tela de Início"')).toBeInTheDocument()
  })

  it('renders nothing while closed', () => {
    snapshot.current = { availability: 'ios', iosStepsOpen: false }
    render(<InstallStepsSheet />)
    expect(screen.queryByText('Toque em Compartilhar')).not.toBeInTheDocument()
  })

  it('closes through the install store when dismissed with Escape', async () => {
    render(<InstallStepsSheet />)
    await screen.findByText('Toque em Compartilhar')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(closeIosSteps).toHaveBeenCalled())
  })
})
