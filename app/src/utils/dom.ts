// The boot stylesheet gives html and body `height: 100%; overflow: auto`, so the
// page scrolls inside the body box and the viewport has nothing to scroll —
// window.scrollTo silently does nothing. Scroll whichever box actually holds the
// offset instead of guessing which one it is.
export function scrollPageToTop(behavior: ScrollBehavior = 'smooth'): void {
  const boxes = [document.scrollingElement, document.documentElement, document.body]
  for (const box of boxes) {
    if (box && box.scrollTop > 0) box.scrollTo({ top: 0, behavior })
  }
}

// Mobile virtual keyboards resize the viewport asynchronously after focus,
// so scrollIntoView has to run after that resize settles, not immediately.
export function focusAndScrollIntoView(el: HTMLElement): void {
  el.focus()
  setTimeout(() => {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, 300)
}

// Read-only fields are not meant to be filled, buttons are included so a Select
// trigger finds its place, and Chakra's hidden native select must never win focus.
const FOCUSABLE_SELECTOR = 'input:not([disabled]):not([readonly]):not([aria-hidden="true"]), select:not([disabled]):not([aria-hidden="true"]), button:not([disabled]):not([aria-hidden="true"])'

// Shared by every advance-to-next-field path, so DOM order is inferred once.
export function focusNextField(current: HTMLElement, delay = 0): void {
  const formElement = current.closest('form')
  if (!formElement) return

  const advance = () => {
    const focusable = Array.from(formElement.querySelectorAll(FOCUSABLE_SELECTOR)) as HTMLElement[]
    const currentIndex = focusable.indexOf(current)
    const next = focusable[currentIndex + 1]
    if (currentIndex > -1 && next) {
      focusAndScrollIntoView(next)
      // A Select opens on a real click, so focus alone leaves it closed.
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
