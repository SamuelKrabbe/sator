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
    // Every consumer renders full-screen outside the shell, so the card owns
    // its own safe-area handling — AcceptTerms is a mandatory gate and lost
    // exactly this when it moved onto AuthCard.
    render(<AuthCard icon={MdLock} title="Entrar"><span>x</span></AuthCard>)
    const style = getComputedStyle(screen.getByTestId('auth-card-shell'))
    // The vars resolve to env(safe-area-inset-*); theme.test.ts pins that.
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
