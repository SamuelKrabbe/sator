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
