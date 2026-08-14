import { render, screen } from '@/test/utils'
import { MarkdownViewer } from './MarkdownViewer'

it('keeps every heading level addressable after the type roles collapse h3 and h4', () => {
    // MarkdownViewer takes its markdown as children, not a prop —
    // LegalPage.tsx:78 calls it as <MarkdownViewer>{doc.markdown}</MarkdownViewer>.
    render(<MarkdownViewer>{'# One\n\n## Two\n\n### Three\n\n#### Four'}</MarkdownViewer>)
    expect(screen.getByRole('heading', { level: 1, name: 'One' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Two' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Three' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 4, name: 'Four' })).toBeInTheDocument()
})
