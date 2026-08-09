import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen } from '@/test/utils'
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
    // Both the old Heading branch and ErrorState show the same copy, so the
    // copy alone can't tell them apart — the icon ErrorState renders is
    // what's actually distinctive (the old branch has none before the title).
    expect(container.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument()
    expect(screen.getByText('Documento não encontrado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeInTheDocument()
})
