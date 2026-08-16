import { render, screen } from '@testing-library/react'
import { type IconType } from 'react-icons'

// M3's fill axis lives in the path data: size, colour and role are identical, so
// geometry is all a test can compare.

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
