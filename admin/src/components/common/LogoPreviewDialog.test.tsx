import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@/test/utils'
import { LogoPreviewDialog } from './LogoPreviewDialog'
import { clearImageCache } from '@/lib/imageCache'

declare const __APP_NAME__: string
declare const __CLIENT_APP_NAME__: string

const IMAGE_ID = '11111111-1111-4111-8111-111111111111'

function stubImageURL() {
    globalThis.fetch = vi.fn(() =>
        Promise.resolve(
            new Response(
                JSON.stringify({
                    url: 'https://example.test/logo.png',
                    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
        ),
    ) as unknown as typeof fetch
}

beforeEach(() => {
    clearImageCache()
    stubImageURL()
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('LogoPreviewDialog', () => {
    it('names the entity whose logo it is showing', async () => {
        render(
            <LogoPreviewDialog
                open
                name="Sementes Germano Golden"
                imageId={IMAGE_ID}
                plate="light"
                onClose={() => { }}
            />,
        )

        expect(await screen.findByText('Sementes Germano Golden')).toBeInTheDocument()
    })

    // Both plates are always offered: the panel exists so staff can compare them,
    // not only to confirm whichever one is already set.
    it('offers both plates as choices', async () => {
        render(
            <LogoPreviewDialog open name="Golden" imageId={IMAGE_ID} plate="light" onClose={() => { }} />,
        )

        expect(await screen.findByRole('radio', { name: /claro/i })).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: /escuro/i })).toBeInTheDocument()
    })

    it('marks the entity current plate as the selected one', async () => {
        render(
            <LogoPreviewDialog open name="Golden" imageId={IMAGE_ID} plate="dark" onClose={() => { }} />,
        )

        await waitFor(() =>
            expect(screen.getByRole('radio', { name: /escuro/i })).toBeChecked(),
        )
    })

    it('reports the picked plate to its caller', async () => {
        const onPlateChange = vi.fn()
        const { user } = { user: (await import('@/test/utils')).userEvent.setup() }
        render(
            <LogoPreviewDialog
                open
                name="Golden"
                imageId={IMAGE_ID}
                plate="light"
                onClose={() => { }}
                onPlateChange={onPlateChange}
            />,
        )

        await user.click(await screen.findByRole('radio', { name: /escuro/i }))

        await waitFor(() => expect(onPlateChange).toHaveBeenCalledWith('dark'))
    })

    // jsdom has no canvas, and a presigned URL can fail CORS in the browser too.
    // Neither may cost the reader the enlarged logo or the plate choice.
    it('still shows the logo and the plates when the ink cannot be measured', async () => {
        render(
            <LogoPreviewDialog open name="Golden" imageId={IMAGE_ID} plate="light" onClose={() => { }} />,
        )

        expect(await screen.findByRole('img', { name: 'Golden' })).toBeInTheDocument()
        expect(screen.queryByTestId('logo-ink-measurement')).not.toBeInTheDocument()
    })

    // Staff read "app" and "admin" as our internal folder names; the panel has to
    // call the two deploys what everyone else calls them.
    it('names both deploys by their configured names', async () => {
        render(
            <LogoPreviewDialog open name="Golden" imageId={IMAGE_ID} plate="light" onClose={() => { }} />,
        )

        const heading = await screen.findByText(new RegExp(__CLIENT_APP_NAME__, 'i'))
        expect(heading).toHaveTextContent(__APP_NAME__)
    })

    it('renders nothing for an entity with no logo', () => {
        render(
            <LogoPreviewDialog open name="Golden" imageId={undefined} plate="light" onClose={() => { }} />,
        )

        expect(screen.getByText(/sem logo/i)).toBeInTheDocument()
    })
})
