import { MemoryRouter } from 'react-router-dom'
import { render, screen } from '@/test/utils'
import { AcceptTerms } from './AcceptTerms'

it('renders the continue action disabled rather than unmounted', () => {
    render(<MemoryRouter><AcceptTerms /></MemoryRouter>)
    const button = screen.getByRole('button', { name: /continuar/i })
    expect(button).toBeDisabled()
})
