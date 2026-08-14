import { render, screen, userEvent } from '@/test/utils'
import { useLanguage } from '@/i18n'

function Probe() {
    const { t, setLanguage } = useLanguage()
    return (
        <>
            <button onClick={() => setLanguage('pt')}>switch</button>
            <p>{t('common.retry')}</p>
        </>
    )
}

it('renders children inside a real LanguageProvider, not the context default', async () => {
    localStorage.setItem('sator-admin-language', 'en')
    render(<Probe />)
    expect(screen.getByText('Try again')).toBeInTheDocument()
    // The context default's setLanguage is a no-op; only a real provider
    // re-renders with the Portuguese dictionary.
    await userEvent.click(screen.getByRole('button', { name: 'switch' }))
    expect(screen.getByText('Tentar novamente')).toBeInTheDocument()
})
