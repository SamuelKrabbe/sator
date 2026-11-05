import { MdLock } from 'react-icons/md'
import { render, screen } from '@/test/utils'
import { AuthCard } from './AuthCard'

it('renders the title as a level-1 heading with its children and footer', () => {
    render(
        <AuthCard icon={MdLock} title="Entrar" subtitle="Acesse o painel" footer={<a href="/x">voltar</a>}>
            <button>enviar</button>
        </AuthCard>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(screen.getByText('Acesse o painel')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'enviar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'voltar' })).toBeInTheDocument()
})

it('omits the subtitle element entirely when no subtitle is given', () => {
    render(<AuthCard icon={MdLock} title="Entrar"><span>x</span></AuthCard>)
    expect(screen.queryByText('Acesse o painel')).not.toBeInTheDocument()
})

it('keeps its content clear of the notch and the home-indicator bar', () => {
    // Quem usa o card renderiza em tela cheia fora da casca, então o card cuida da safe-area; o
    // AcceptTerms perdeu exatamente isso quando veio para cá.
    render(<AuthCard icon={MdLock} title="Entrar"><span>x</span></AuthCard>)
    const style = getComputedStyle(screen.getByTestId('auth-card-shell'))
    // As vars resolvem para env(safe-area-inset-*); o theme.test.ts garante isso.
    expect(style.paddingTop).toContain('--chakra-spacing-safe-top')
    expect(style.paddingBottom).toContain('--chakra-spacing-safe-bottom')
})

it('lets a denser screen ask for a wider card', () => {
    const { rerender } = render(<AuthCard icon={MdLock} title="Entrar"><span>x</span></AuthCard>)
    const column = () => getComputedStyle(screen.getByTestId('auth-card-column')).maxWidth
    expect(column()).toBe('400px')
    rerender(<AuthCard icon={MdLock} title="Entrar" maxW="440px"><span>x</span></AuthCard>)
    expect(column()).toBe('440px')
})
