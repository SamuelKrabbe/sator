// Mobile virtual keyboards resize the viewport asynchronously after focus,
// so scrollIntoView has to run after that resize settles, not immediately.
export function focusAndScrollIntoView(el: HTMLElement): void {
  el.focus()
  setTimeout(() => {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, 300)
}

// Read-only inputs (e.g. a computed/display-only value) are skipped — they
// aren't meant to be filled in, so they shouldn't sit in the advance chain.
// Buttons are included so a Select's trigger (type="button", not "submit")
// can find its own position in the chain, not just the final submit button.
// aria-hidden is excluded too — Chakra's <Select.HiddenSelect> renders an
// invisible native <select aria-hidden="true"> right next to every visible
// trigger for form semantics, and it would otherwise be mistaken for "the
// next field" (focus lands on it invisibly and the chain dead-ends there).
const FOCUSABLE_SELECTOR = 'input:not([disabled]):not([readonly]):not([aria-hidden="true"]), select:not([disabled]):not([aria-hidden="true"]), button:not([disabled]):not([aria-hidden="true"])'

// Shared by every "advance to the next field" interaction (Enter on an
// input, selecting a value in a FormSelect) so the field order only has to
// be inferred from the DOM once.
export function focusNextField(current: HTMLElement, delay = 0): void {
  const formElement = current.closest('form')
  if (!formElement) return

  const advance = () => {
    const focusable = Array.from(formElement.querySelectorAll(FOCUSABLE_SELECTOR)) as HTMLElement[]
    const currentIndex = focusable.indexOf(current)
    const next = focusable[currentIndex + 1]
    if (currentIndex > -1 && next) {
      focusAndScrollIntoView(next)
      // A Select's trigger button only tracks "focused" on focus() — its
      // listbox state machine only opens on an actual click event, so
      // advancing focus alone leaves it closed and the user has to click anyway.
      if (next instanceof HTMLButtonElement && next.getAttribute('role') === 'combobox') {
        next.click()
      }
    }
  }

  if (delay > 0) {
    setTimeout(advance, delay)
  } else {
    advance()
  }
}
