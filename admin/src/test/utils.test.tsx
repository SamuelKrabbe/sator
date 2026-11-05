import { render, screen, userEvent } from '@/test/utils'
import { useLanguage } from '@/i18n'

function Probe() {
    const { t, setLanguage } = useLanguage()
    return (
        <>
            <button onClick={() => setLanguage('en')}>switch</button>
            <p>{t('common.retry')}</p>
        </>
    )
}

it('renders children inside a real LanguageProvider, not the context default', async () => {
    render(<Probe />)
    expect(screen.getByText('Tentar novamente')).toBeInTheDocument()
    // O setLanguage padrão do contexto não faz nada; só um provider real renderiza de novo com o
    // dicionário em inglês.
    await userEvent.click(screen.getByRole('button', { name: 'switch' }))
    expect(screen.getByText('Try again')).toBeInTheDocument()
})
