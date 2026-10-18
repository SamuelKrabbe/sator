import { afterEach, describe, expect, it, vi } from 'vitest'
import { focusAndScrollIntoView, focusNextField } from './dom'

describe('focusAndScrollIntoView', () => {
  afterEach(() => {
    vi.useRealTimers()
    document.body.replaceChildren()
  })

  it('scrolls only once the virtual keyboard has had time to resize the viewport', () => {
    vi.useFakeTimers()
    const field = document.body.appendChild(document.createElement('input'))
    const scroll = vi.spyOn(field, 'scrollIntoView')

    focusAndScrollIntoView(field)
    expect(document.activeElement).toBe(field)
    expect(scroll).not.toHaveBeenCalled()

    vi.advanceTimersByTime(300)
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' })
  })

  // The timer outlives the test that armed it. Without the setup shim it throws
  // from a bare Timeout on CI's slower runner and kills the worker.
  it('leaves a scroll that fires after its field unmounted harmless', () => {
    vi.useFakeTimers()
    const field = document.body.appendChild(document.createElement('input'))

    focusAndScrollIntoView(field)
    field.remove()

    expect(() => vi.advanceTimersByTime(300)).not.toThrow()
  })
})

describe('focusNextField', () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  it('skips a control taken out of the tab order, such as a combobox chevron', () => {
    document.body.innerHTML = `<form>
      <input id="a" />
      <button type="button" tabindex="-1" id="chevron"></button>
      <input id="b" />
    </form>`

    focusNextField(document.getElementById('a') as HTMLElement)

    expect(document.activeElement).toBe(document.getElementById('b'))
  })

  it('skips a segmented control, which is not a field to type into', () => {
    document.body.innerHTML = `<form>
      <input id="a" />
      <input type="radio" name="mode" value="weight" checked />
      <input type="radio" name="mode" value="target" />
      <input id="b" />
    </form>`

    focusNextField(document.getElementById('a') as HTMLElement)

    expect(document.activeElement).toBe(document.getElementById('b'))
  })
})
