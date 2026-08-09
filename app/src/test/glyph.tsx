import { render, screen } from '@testing-library/react'
import { type IconType } from 'react-icons'

// M3's fill axis is carried entirely by the path data — filled and outlined
// variants share size, colour and role, so the only thing a test can compare
// is the drawn geometry.

/** The path data a given icon component draws, for comparison. */
export function glyphOf(Icon: IconType): string {
    const { container, unmount } = render(<Icon />)
    const markup = container.querySelector('svg')?.innerHTML ?? ''
    unmount()
    return markup
}

/** The path data of the single icon inside the link with this accessible name. */
export function glyphInLink(name: string): string {
    const link = screen.getByRole('link', { name })
    return link.querySelector('svg')?.innerHTML ?? ''
}
