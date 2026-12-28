// O stylesheet de boot faz do body a caixa de rolagem, então window.scrollTo não faz nada;
// rola a caixa que de fato guarda o offset.
export function scrollPageToTop(behavior: ScrollBehavior = 'smooth'): void {
  const boxes = [document.scrollingElement, document.documentElement, document.body]
  for (const box of boxes) {
    if (box && box.scrollTop > 0) box.scrollTo({ top: 0, behavior })
  }
}

// Teclados virtuais redimensionam a viewport de forma assíncrona após o foco, então o
// scrollIntoView tem de rodar depois desse resize, não na hora.
export function focusAndScrollIntoView(el: HTMLElement): void {
  el.focus()
  // Com mouse não há teclado virtual a desviar, e centralizar pulava a página a cada clique.
  const block = window.matchMedia('(pointer: fine)').matches ? 'nearest' : 'center'
  setTimeout(() => {
    el.scrollIntoView({ block, behavior: 'smooth' })
  }, 300)
}

// Pula campos read-only, radios (controle segmentado não se digita), o select nativo oculto
// do Chakra e botões tabindex=-1 (chevron de combobox); outros botões ficam para um gatilho de Select achar seu lugar.
const FOCUSABLE_SELECTOR = 'input:not([disabled]):not([type="radio"]):not([readonly]):not([aria-hidden="true"]), select:not([disabled]):not([aria-hidden="true"]), button:not([disabled]):not([aria-hidden="true"]):not([tabindex="-1"])'

// Comum a todo caminho de avançar campo, para a ordem do DOM ser inferida uma vez.
export function focusNextField(current: HTMLElement, delay = 0): void {
  const formElement = current.closest('form')
  if (!formElement) return

  const advance = () => {
    const focusable = Array.from(formElement.querySelectorAll(FOCUSABLE_SELECTOR)) as HTMLElement[]
    const currentIndex = focusable.indexOf(current)
    const next = focusable[currentIndex + 1]
    if (currentIndex > -1 && next) {
      focusAndScrollIntoView(next)
      // Um Select abre com clique real, então só o foco o deixa fechado.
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
