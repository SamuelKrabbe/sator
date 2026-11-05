import { render, screen } from '@testing-library/react'
import { type IconType } from 'react-icons'

// O eixo de preenchimento do M3 está no path: tamanho, cor e papel são iguais, então
// a geometria é tudo que um teste pode comparar.

/** O path que um componente de ícone desenha, para comparação. */
export function glyphOf(Icon: IconType): string {
    const { container, unmount } = render(<Icon />)
    const markup = container.querySelector('svg')?.innerHTML ?? ''
    unmount()
    return markup
}

/** O path do único ícone dentro do link com este nome acessível. */
export function glyphInLink(name: string): string {
    const link = screen.getByRole('link', { name })
    return link.querySelector('svg')?.innerHTML ?? ''
}
