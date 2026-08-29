import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PageHeaderProvider, usePageHeader, usePageHeaderTitle, PageActions, PAGE_ACTIONS_SLOT_ID } from './PageHeaderContext'

function HeaderProbe() {
  const titleKey = usePageHeaderTitle()
  return (
    <div>
      <span data-testid="title">{titleKey ?? 'none'}</span>
      <div id={PAGE_ACTIONS_SLOT_ID} data-testid="slot" />
    </div>
  )
}

function Page({ titleKey }: { titleKey: 'pageTitles.users' | null }) {
  usePageHeader(titleKey)
  return (
    <PageActions>
      <button>Novo usuário</button>
    </PageActions>
  )
}

describe('PageHeaderContext', () => {
  it('starts with no title', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('none')
  })

  it('publishes a page title', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('pageTitles.users')
  })

  it('clears the title when the page unmounts', () => {
    const { rerender } = render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    rerender(
      <PageHeaderProvider>
        <HeaderProbe />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('title')).toHaveTextContent('none')
  })

  it('portals actions into the header slot', () => {
    render(
      <PageHeaderProvider>
        <HeaderProbe />
        <Page titleKey="pageTitles.users" />
      </PageHeaderProvider>,
    )
    expect(screen.getByTestId('slot')).toContainElement(screen.getByRole('button', { name: 'Novo usuário' }))
  })
})
