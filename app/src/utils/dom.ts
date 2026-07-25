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
const FOCUSABLE_SELECTOR = 'input:not([disabled]):not([readonly]), select:not([disabled]), button:not([disabled])'

// Shared by every "advance to the next field" interaction (Enter on an
// input, selecting a value in a FormSelect) so the field order only has to
// be inferred from the DOM once.
export function focusNextField(current: HTMLElement, delay = 0): void {
  const formElement = current.closest('form')
  if (!formElement) return

  const advance = () => {
    const focusable = Array.from(formElement.querySelectorAll(FOCUSABLE_SELECTOR)) as HTMLElement[]
    const currentIndex = focusable.indexOf(current)
    if (currentIndex > -1 && focusable[currentIndex + 1]) {
      focusAndScrollIntoView(focusable[currentIndex + 1])
    }
  }

  if (delay > 0) {
    setTimeout(advance, delay)
  } else {
    advance()
  }
}
