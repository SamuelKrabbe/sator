import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { system } from '@/theme'
import type { DictKey } from '@/i18n'
import { textStyles } from '@/theme/tokens'
import { Header } from './Header'
import { PageHeaderProvider, usePageHeader } from './PageHeaderContext'

vi.mock('./AccountSurface', () => ({
  AccountSurface: ({ trigger }: { trigger: React.ReactNode }) => <div>{trigger}</div>,
}))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))
const { authState } = vi.hoisted(() => ({ authState: { user: null, userIsSuperuser: false } }))
vi.mock('@/features/auth', () => ({ useAuth: () => authState }))

function renderHeader(titleKey?: DictKey, backTo?: string) {
  return render(
    // O system do app, não o defaultSystem: este arquivo verifica um papel tipográfico, que só
    // resolve com os textStyles reais.
    <ChakraProvider value={system}>
      <MemoryRouter>
        <PageHeaderProvider>
          <TitleSetter titleKey={titleKey} backTo={backTo} />
          <Header />
        </PageHeaderProvider>
      </MemoryRouter>
    </ChakraProvider>,
  )
}

function TitleSetter({ titleKey, backTo }: { titleKey?: DictKey; backTo?: string }) {
  usePageHeader(titleKey ?? 'pageTitles.cultivars', backTo)
  return null
}

describe('Header', () => {
  // O deslize equivalente no app/ (título do header um degrau abaixo dos títulos dos cards) dava
  // para verificar e nunca foi verificado.
  it('renders the page title one type step above the card titles beneath it', () => {
    renderHeader('pageTitles.cultivars')
    const title = screen.getByRole('heading', { name: 'Cultivares' })
    expect(title).toHaveStyle({ fontSize: textStyles.sectionTitle.value.fontSize })
  })

  // A sidebar nomeia a página em lg; um título pintado só a repetia.
  it('keeps the title visible below `lg` and screen-reader-only at `lg`', () => {
    const { unmount } = renderHeader('pageTitles.cultivars')
    expect(screen.getByRole('heading', { name: 'Cultivares' })).not.toHaveStyle({ position: 'absolute' })
    unmount()

    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => { },
      removeListener: () => { },
      addEventListener: () => { },
      removeEventListener: () => { },
      dispatchEvent: () => false,
    }))
    try {
      renderHeader('pageTitles.cultivars')
      expect(screen.getByRole('heading', { level: 1, name: 'Cultivares' })).toHaveStyle({ position: 'absolute', width: '1px' })
    } finally {
      matchMediaSpy.mockRestore()
    }
  })

  // Uma página de registro no celular não tem sidebar nem breadcrumb: a seta é o único jeito de subir.
  it('shows a back arrow to the parent list below `lg` on a record page', () => {
    renderHeader('pageTitles.partners', '/partners')
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/partners')
  })

  it('shows no back arrow on a list page', () => {
    renderHeader('pageTitles.partners')
    expect(screen.queryByRole('link', { name: 'Voltar' })).not.toBeInTheDocument()
  })

  it('mounts its own account trigger below `lg`, where the sidebar is hidden', () => {
    // O setup dos testes fixa matchMedia em matches:false, então `lg` nunca casa: o mesmo regime em
    // que o trigger da própria Sidebar fica oculto por CSS.
    renderHeader()
    expect(screen.getByRole('button', { name: 'Conta' })).toBeInTheDocument()
  })

  // Duas superfícies montadas assinam o mesmo estado de URL, então um clique controlaria as duas raízes.
  it('does not mount its own account trigger at `lg`, where the sidebar takes over', () => {
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => { },
      removeListener: () => { },
      addEventListener: () => { },
      removeEventListener: () => { },
      dispatchEvent: () => false,
    }))
    renderHeader()
    expect(screen.queryByRole('button', { name: 'Conta' })).not.toBeInTheDocument()
    matchMediaSpy.mockRestore()
  })

  it('opens the superuser tip from the keyboard', async () => {
    const matchMediaSpy = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: () => { },
      removeListener: () => { },
      addEventListener: () => { },
      removeEventListener: () => { },
      dispatchEvent: () => false,
    }))
    authState.userIsSuperuser = true
    try {
      renderHeader()
      const chip = screen.getByRole('button', { name: /superusuário/ })
      chip.focus()
      await userEvent.keyboard('{Enter}')
      expect(chip).toHaveAttribute('aria-expanded', 'true')
    } finally {
      authState.userIsSuperuser = false
      matchMediaSpy.mockRestore()
    }
  })
})
