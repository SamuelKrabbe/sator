import { render, screen } from '@/test/utils'
import { FeedbackDialog } from './FeedbackDialog'

it('gives the message textarea an accessible name from its label', () => {
    render(<FeedbackDialog open onOpenChange={() => {}} />)
    expect(screen.getByRole('textbox', { name: 'Mensagem' })).toBeInTheDocument()
})
