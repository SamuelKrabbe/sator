import { describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { RangeInput } from './cards'

describe('RangeInput', () => {
  it('reports a blur only when focus leaves the pair, so the max can be typed before the order is judged', async () => {
    const onBlur = vi.fn()
    const user = userEvent.setup()
    render(
      <>
        <RangeInput label="Proteína" unit="%" value={{ lower: null, upper: null }} onChange={() => {}} onBlur={onBlur} />
        <button type="button">fora</button>
      </>,
    )

    await user.click(screen.getByLabelText(/Proteína, M[ií]n/))
    await user.tab()
    expect(onBlur).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'fora' }))
    expect(onBlur).toHaveBeenCalledTimes(1)
  })
})
