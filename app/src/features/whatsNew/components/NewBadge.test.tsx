import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@/test/utils'
import { markFeatureUsed } from '../storage'
import { NewBadge } from './NewBadge'

beforeEach(() => localStorage.clear())

describe('NewBadge', () => {
  it('writes "Novo" as a pill beside a text control', () => {
    render(<NewBadge featureId="plantTarget" variant="pill" />)

    expect(screen.getByText('Novo')).toBeInTheDocument()
  })

  it('draws a dot with no text, hidden from assistive technology, on an icon button', () => {
    const { container } = render(<NewBadge featureId="history" variant="dot" />)

    expect(screen.queryByText('Novo')).not.toBeInTheDocument()
    expect(container.querySelector('[data-new-badge="history"]')).toHaveAttribute('aria-hidden', 'true')
  })

  it('renders nothing once the feature has been used', () => {
    markFeatureUsed('history')
    const { container } = render(<NewBadge featureId="history" variant="dot" />)

    expect(container.querySelector('[data-new-badge]')).toBeNull()
  })
})
