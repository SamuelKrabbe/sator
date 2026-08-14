import { render, screen } from '@/test/utils'
import { MarkdownViewer } from './MarkdownViewer'

it('keeps every heading level addressable after the type roles collapse h3 and h4', () => {
    // MarkdownViewer takes its markdown as children, not a prop —
    // LegalPage.tsx:78 calls it as <MarkdownViewer>{doc.markdown}</MarkdownViewer>.
    // No leading h1 here: the viewer drops that one, which the next test pins.
    render(<MarkdownViewer>{'Intro\n\n## Two\n\n### Three\n\n#### Four'}</MarkdownViewer>)
    expect(screen.getByRole('heading', { level: 2, name: 'Two' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Three' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 4, name: 'Four' })).toBeInTheDocument()
})

it('drops the document title, which the screen already renders as its heading', () => {
    render(<MarkdownViewer>{'# Privacy Policy\n\n**Last updated:** today\n\n## 1. Intro'}</MarkdownViewer>)
    expect(screen.queryByRole('heading', { name: 'Privacy Policy' })).not.toBeInTheDocument()
    // The body has to survive intact — a greedy strip would take the line under it.
    expect(screen.getByText('Last updated:')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '1. Intro' })).toBeInTheDocument()
})

it('only drops an h1 that opens the document', () => {
    render(<MarkdownViewer>{'Preamble\n\n# Appendix A\n\n## A.1'}</MarkdownViewer>)
    expect(screen.getByRole('heading', { level: 1, name: 'Appendix A' })).toBeInTheDocument()
})
