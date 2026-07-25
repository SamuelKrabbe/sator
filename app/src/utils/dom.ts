// Mobile virtual keyboards resize the viewport asynchronously after focus,
// so scrollIntoView has to run after that resize settles, not immediately.
export function focusAndScrollIntoView(el: HTMLElement): void {
  el.focus()
  setTimeout(() => {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, 300)
}
