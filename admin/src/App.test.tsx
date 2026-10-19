import { beforeEach, describe, expect, it, vi } from 'vitest'
import { userEvent, waitFor, loginAs, acceptLegalTerms } from '@/test/utils'

const { loginMock, getMeMock } = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    getMe: getMeMock,
}))
vi.mock('@/features/partners/api', () => ({
    getPartners: vi.fn().mockResolvedValue([]),
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
    getAllBrands: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: vi.fn().mockResolvedValue([]),
    getCultivarSpecies: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/features/users/api', () => ({
    getUsers: vi.fn().mockResolvedValue([]),
}))

const owner = {
    id: 'user-1',
    email: 'owner@example.com',
    name: 'Owner',
    is_superuser: true,
    avatar_image_id: '',
    created_at: '',
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
})

describe('Layout skip link', () => {
    it('is the first Tab stop and moves focus to the main content', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(owner)
        getMeMock.mockResolvedValueOnce(null)
        getMeMock.mockResolvedValue(owner)
        await loginAs(owner.email, 'password')

        const user = userEvent.setup()
        const skip = await waitFor(() => {
            const link = document.querySelector<HTMLAnchorElement>('a[href="#main-content"]')
            if (!link) throw new Error('skip link not mounted yet')
            return link
        })
        await user.tab()
        expect(skip).toHaveFocus()

        await user.keyboard('{Enter}')
        expect(document.getElementById('main-content')).toHaveFocus()
    })
})
