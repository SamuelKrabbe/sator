import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { render, screen, userEvent } from '@/test/utils'
import { LegalPage } from './LegalPage'

function renderAt(route: string) {
    return render(
        <MemoryRouter initialEntries={[route]}>
            <Routes><Route path="/legal/:document" element={<LegalPage />} /></Routes>
        </MemoryRouter>,
    )
}

it('shows an ErrorState, not an improvised heading, for an unknown document', () => {
    const { container } = renderAt('/legal/does-not-exist')
    // Both branches show the same copy, so the icon is what actually distinguishes
    // ErrorState from the old heading.
    expect(container.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument()
    expect(screen.getByText('Documento não encontrado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeInTheDocument()
})

function Probe() {
    const location = useLocation()
    return <span data-testid="path">{location.pathname}</span>
}

function renderHistory(entries: string[]) {
    return render(
        <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
            <Routes>
                <Route path="/legal/:document" element={<LegalPage />} />
                <Route path="*" element={<Probe />} />
            </Routes>
        </MemoryRouter>,
    )
}

// A cold load from a shared link has no in-app entry behind it: back would leave the app.
it.each(['/legal/privacy', '/legal/does-not-exist'])('goes home rather than out of the app on a cold load of %s', async (route) => {
    renderHistory([route])
    await userEvent.click(screen.getAllByRole('button', { name: 'Voltar' })[0])
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/)
})

it('steps back to the page it was opened from', async () => {
    renderHistory(['/cultivars', '/legal/privacy'])
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(screen.getByTestId('path')).toHaveTextContent('/cultivars')
})
