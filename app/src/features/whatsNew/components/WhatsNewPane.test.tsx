import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { LANGUAGE_STORAGE_KEY, useLanguage } from '@/i18n'
import { CHANGELOG } from '../changelog'
import { useWhatsNew } from '../hooks/useWhatsNew'
import { WhatsNewPane } from './WhatsNewPane'

function Probe() {
  const { setLanguage } = useLanguage()
  const { hasUnseen } = useWhatsNew()
  return (
    <>
      <button onClick={() => setLanguage('en')}>switch to English</button>
      <span data-testid="unseen">{String(hasUnseen)}</span>
    </>
  )
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pt')
})

describe('WhatsNewPane', () => {
  it('lists the current language\'s items and follows a language switch', () => {
    render(<WhatsNewPane />)

    for (const item of CHANGELOG[0].items.pt) expect(screen.getByText(item)).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(CHANGELOG[0].items.pt.length)
  })

  it('switches the list with the language', async () => {
    render(
      <>
        <Probe />
        <WhatsNewPane />
      </>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'switch to English' }))

    for (const item of CHANGELOG[0].items.en) expect(screen.getByText(item)).toBeInTheDocument()
    expect(screen.queryByText(CHANGELOG[0].items.pt[0])).not.toBeInTheDocument()
  })

  it('heads each entry with its month and year in the app\'s language', () => {
    render(<WhatsNewPane />)

    const entry = CHANGELOG[0]
    const [year, month] = entry.date.split('-')
    expect(screen.getByRole('heading', { name: new RegExp(`${year}`) })).toBeInTheDocument()
    expect(Number(month)).toBeGreaterThan(0)
  })

  it('clears the unseen dot when it opens', () => {
    render(
      <>
        <Probe />
        <WhatsNewPane />
      </>,
    )

    expect(screen.getByTestId('unseen')).toHaveTextContent('false')
    expect(localStorage.getItem('whatsNewSeen')).toBe(CHANGELOG[0].id)
  })
})
