import { render, screen } from '@/test/utils'
import { MarkdownViewer } from './MarkdownViewer'

it('keeps every heading level addressable after the type roles collapse h3 and h4', () => {
    // O Markdown chega como children, não prop. Sem h1 inicial: o viewer o descarta, o que o
    // próximo teste garante.
    render(<MarkdownViewer>{'Intro\n\n## Two\n\n### Three\n\n#### Four'}</MarkdownViewer>)
    expect(screen.getByRole('heading', { level: 2, name: 'Two' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Three' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 4, name: 'Four' })).toBeInTheDocument()
})

it('drops the document title, which the screen already renders as its heading', () => {
    render(<MarkdownViewer>{'# Privacy Policy\n\n**Last updated:** today\n\n## 1. Intro'}</MarkdownViewer>)
    expect(screen.queryByRole('heading', { name: 'Privacy Policy' })).not.toBeInTheDocument()
    // O corpo precisa sobreviver inteiro: uma remoção gulosa levaria a linha de baixo.
    expect(screen.getByText('Last updated:')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '1. Intro' })).toBeInTheDocument()
})

it('only drops an h1 that opens the document', () => {
    render(<MarkdownViewer>{'Preamble\n\n# Appendix A\n\n## A.1'}</MarkdownViewer>)
    expect(screen.getByRole('heading', { level: 1, name: 'Appendix A' })).toBeInTheDocument()
})
