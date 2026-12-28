import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import type { CultivarResponse } from '@/features/cultivars'
import type { StandardWithPms } from '@/features/standards'
import { calculateResults, type FormState } from '@/features/calculator'
import { deleteAllCultivars } from '@/features/cultivars'
import { replaceAllStandards } from '@/features/standards/storage'
import { toaster } from '@/components/ui'
import { formatCountValue, formatCurrency } from '@/utils/formatting'
import { parseCalculatedNumber } from '@/utils/numbers'
import { useLocation } from 'react-router-dom'
import { act, screen, userEvent, waitFor, within, loginAs, acceptLegalTerms, renderApp } from '@/test/utils'
import { stubWideWindow } from '@/test/wideWindow'
declare const __APP_NAME__: string
const BRAND_STORAGE_KEY = `@${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}:partner_brand`

if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false
}
if (typeof Element.prototype.setPointerCapture !== 'function') {
    Element.prototype.setPointerCapture = vi.fn()
}
if (typeof Element.prototype.releasePointerCapture !== 'function') {
    Element.prototype.releasePointerCapture = vi.fn()
}
if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver
}
if (typeof globalThis.IntersectionObserver === 'undefined') {
    globalThis.IntersectionObserver = class {
        root = null
        rootMargin = ''
        thresholds: number[] = []
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
            return []
        }
    } as unknown as typeof IntersectionObserver
}

const {
    loginMock,
    getPartnerByIDMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
    getBrsStandardsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
    getBrsStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
}))

// O AuthProvider carrega o vendedor com getPartnerByID; todo render autenticado precisa dele.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
}))

// O CultivarsProvider faz bootstrap a cada montagem, então a sync dele precisa de mock.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// O useStandards também faz bootstrap a cada montagem.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

// Os padrões BRS são buscados sempre que a cultivar selecionada é is_brs.
vi.mock('@/features/standards/brsApi', () => ({
    getBrsStandards: getBrsStandardsMock,
    getCachedBrsStandards: vi.fn().mockResolvedValue([]),
}))

const { buildPdfDocumentMock, downloadFileMock } = vi.hoisted(() => ({
    buildPdfDocumentMock: vi.fn(),
    downloadFileMock: vi.fn(),
}))

// Um documento jsPDF real não roda no jsdom; aqui só a entrega importa.
vi.mock('@/lib/pdf', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    buildPdfDocument: buildPdfDocumentMock,
}))

const { maybeOfferInstallMock } = vi.hoisted(() => ({ maybeOfferInstallMock: vi.fn() }))

vi.mock('@/features/install/installToast', () => ({ maybeOfferInstall: maybeOfferInstallMock }))

vi.mock('@/lib/share', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    downloadFile: downloadFileMock,
}))

function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
        // partner_id vazio deixa o efeito de sync do parceiro no AuthProvider sem efeito,
        // então o valor resolvido de getPartnerByID não importa aqui.
        partner_id: '',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        can_sell_brs: false,
        created_at: '',
    }
}

function cultivar(): CultivarResponse {
    return {
        id: 'cultivar-1',
        name: 'BRS Piatã',
        created_by: '',
        updated_by: '',
        created_at: '',
        updated_at: '',
        is_brs: false,
        species: null,
        species_genus: null,
        species_label: null,
    }
}

function standards(): StandardWithPms[] {
    return [
        { id: 'podium', name: 'Podium', pms: { [cultivar().id]: 25 } },
        { id: 'golden', name: 'Golden', pms: { [cultivar().id]: 30 } },
    ]
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    getCultivarsMock.mockResolvedValue([cultivar()])
    getCultivarsWithDetailsMock.mockResolvedValue([{ ...cultivar(), details: null }])
    getPartnerByIDMock.mockResolvedValue(null)
    getStandardsMock.mockResolvedValue(standards())
    getBrsStandardsMock.mockResolvedValue([])
    buildPdfDocumentMock.mockResolvedValue({
        doc: { output: vi.fn(() => new Blob(['fake'], { type: 'application/pdf' })) },
        filename: 'test.pdf',
        shareTitle: 'Test title',
        shareText: 'Test text',
    })
    downloadFileMock.mockImplementation(() => {})
})

// Os dois testes de comparação precisam antes de um resultado calculado na tela.
async function loginFillAndCalculate(user: ReturnType<typeof userEvent.setup>) {
    acceptLegalTerms()
    loginMock.mockResolvedValue(brand())

    await loginAs('ABCD')

    const [cultivarSelect] = await waitFor(() => {
        const combos = screen.getAllByRole('combobox')
        expect(combos).toHaveLength(3)
        return combos
    })

    await user.click(cultivarSelect)
    await user.click(await screen.findByRole('option', { name: cultivar().name }))
    await user.click(await screen.findByRole('option', { name: 'Podium' }))
    await user.click(await screen.findByRole('option', { name: 'A lanço' }))

    const numericInputs = screen
        .getAllByRole('textbox')
        .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
    const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

    await user.type(purityInput, '99')
    await user.type(viabilityInput, '90')
    await user.type(germinationInput, '85')
    await user.type(weightInput, '15')
    await user.type(priceInput, '25')

    await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
    await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
}

// Mesma sequência de loginFillAndCalculate, com o nome que o teste de ênfase abaixo espera.
async function renderCalculatedResult() {
    const user = userEvent.setup()
    await loginFillAndCalculate(user)
}

describe('SPVCalculator flow', () => {
    // Roda a mesma sequência pesada dos testes abaixo, então precisa do mesmo timeout.
    it('shows the same em dash as the cultivar cards while no PMS is known', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        expect(await screen.findByTestId('known-pms-input')).toHaveTextContent('—')
    })

    it('emphasises exactly one metric in the result', async () => {
        await renderCalculatedResult()
        const emphasised = document.querySelectorAll('[data-emphasis="true"]')
        expect(emphasised).toHaveLength(1)
    }, 15000)

    // Interação mais pesada da suíte; 5000ms é pouco num runner lento.
    it('calculates and displays SPV results for a filled-in form', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        // Após o login cai em "/" (a calculadora); espera as opções de cultivar, carregadas
        // de forma assíncrona pela API mockada, ficarem selecionáveis.
        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))

        // Escolher um valor avança e abre o próximo select, então não é preciso clicar no
        // gatilho: escolhe direto na listbox.
        await user.click(await screen.findByRole('option', { name: 'Podium' }))

        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

        const form: FormState = {
            cultivarName: cultivar().name,
            cultivarStandard: 'podium',
            customPMS: null,
            plantationMethod: 'throw',
            plantationLineSpacing: '',
            purityPoint: '99',
            viability: '90',
            germination: '85',
            weightPerHectare: '15',
            pricePerKg: '25',
            quantityMode: 'weight',
            plantTarget: '',
        }

        const numericInputs = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
        expect(numericInputs).toHaveLength(5)
        const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

        await user.type(purityInput, form.purityPoint)
        await user.type(viabilityInput, form.viability)
        await user.type(germinationInput, form.germination)
        await user.type(weightInput, form.weightPerHectare)
        await user.type(priceInput, form.pricePerKg)

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        // Derivado do utilitário real para a asserção não se descolar da fórmula.
        const expected = calculateResults(form, cultivar(), standards(), 'pt')

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        // A tela de resultado formata as contagens no render (o cálculo não arredonda mais),
        // então a expectativa também formata.
        expect(
            screen.getByText(formatCountValue(parseCalculatedNumber(expected.pureAndViableSeedsPerM2), 'pt-BR')),
        ).toBeInTheDocument()
        expect(
            screen.getByText(formatCountValue(parseCalculatedNumber(expected.establishedPlantsPerM2), 'pt-BR')),
        ).toBeInTheDocument()
        expect(
            screen.getByText(formatCurrency(parseCalculatedNumber(expected.investmentPerHectare), 'pt')),
        ).toBeInTheDocument()

        // Gerar o PDF está fora do escopo no jsdom; só o gatilho é verificado.
        await waitFor(() =>
            expect(screen.getAllByRole('button', { name: 'Gerar PDF' })).toHaveLength(1),
        )
    }, 15000)

    // Enter no último campo deve submeter nativamente, como clicar em Calcular.
    it('calculates when Enter is pressed in the last field', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))
        await user.click(await screen.findByRole('option', { name: 'Podium' }))
        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

        const numericInputs = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
        const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

        await user.type(purityInput, '99')
        await user.type(viabilityInput, '90')
        await user.type(germinationInput, '85')
        await user.type(weightInput, '15')
        await user.type(priceInput, '25')
        await user.keyboard('{Enter}')

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
    }, 15000)

    // O motion torna focável um wrapper com whileTap, então o Tab caía numa div que o
    // Enter não ativa.
    it('calculates when Tab moves from the last field to the button and Enter is pressed', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))
        await user.click(await screen.findByRole('option', { name: 'Podium' }))
        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

        const numericInputs = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
        const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = numericInputs

        await user.type(purityInput, '99')
        await user.type(viabilityInput, '90')
        await user.type(germinationInput, '85')
        await user.type(weightInput, '15')
        await user.type(priceInput, '25')
        await user.tab()
        expect(screen.getByRole('button', { name: 'Calcular resultados' })).toHaveFocus()
        await user.keyboard('{Enter}')

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        // Os wrappers de toque do resultado também ficam fora da ordem de Tab. Partes do Ark
        // (a raiz do toast) são focáveis de propósito; uma div solta não.
        const wrappers = screen.getAllByRole('button').map(button => button.parentElement)
        expect(wrappers.filter(el => el?.getAttribute('tabindex') === '0' && !el.hasAttribute('data-scope'))).toHaveLength(0)
    }, 15000)

    // Protege contra o crash em que trocar a cultivar deixava customPMS null com o campo
    // vazio, e o Calcular passava pela validação.
    it('requires a typed PMS after switching to a cultivar with no recorded value for the selected standard', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const cultivarA: CultivarResponse = { ...cultivar(), id: 'cultivar-a', name: 'BRS Piatã' }
        const cultivarB: CultivarResponse = { ...cultivar(), id: 'cultivar-b', name: 'BRS Zuri' }
        // O Podium tem PMS registrado só para a cultivar A; a B não tem registro, que é
        // exatamente a lacuna em que o bug caía.
        const gappedStandards: StandardWithPms[] = [
            { id: 'podium', name: 'Podium', pms: { [cultivarA.id]: 25 } },
        ]
        getCultivarsMock.mockResolvedValue([cultivarA, cultivarB])
        getCultivarsWithDetailsMock.mockResolvedValue([
            { ...cultivarA, details: null },
            { ...cultivarB, details: null },
        ])
        getStandardsMock.mockResolvedValue(gappedStandards)

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivarA.name }))
        await user.click(await screen.findByRole('option', { name: 'Podium' }))
        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

        // O Podium está registrado para a cultivar A: o campo de PMS aparece somente leitura.
        expect(await screen.findByTestId('known-pms-input')).toBeInTheDocument()
        expect(screen.queryByTestId('custom-pms-input')).not.toBeInTheDocument()

        // A escolha do método avança para o próximo campo num timer; deixe-o chegar, ou ele rouba
        // o foco do select de padrão que a próxima escolha de cultivar abre.
        await waitFor(() => expect(document.activeElement).toHaveAttribute('inputmode', 'decimal'))

        // Troca só a cultivar; a seleção de padrão (Podium) fica intacta, como na reprodução
        // relatada.
        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivarB.name }))

        // Fecha de forma determinística em vez de disputar com a reabertura atrasada do FormSelect.
        await waitFor(() => expect(screen.getByRole('option', { name: 'Podium' })).toBeInTheDocument())
        await user.keyboard('{Escape}')

        // O Podium não tem registro para a cultivar B: o campo deve aparecer editável e vazio,
        // não obsoleto.
        const customPmsInput = await screen.findByTestId('custom-pms-input')
        expect(customPmsInput).toHaveValue('')
        expect(screen.queryByTestId('known-pms-input')).not.toBeInTheDocument()

        const otherInputs = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'custom-pms-input')
        expect(otherInputs).toHaveLength(5)
        const [purityInput, viabilityInput, germinationInput, weightInput, priceInput] = otherInputs

        await user.type(purityInput, '99')
        await user.type(viabilityInput, '90')
        await user.type(germinationInput, '85')
        await user.type(weightInput, '15')
        await user.type(priceInput, '25')

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        // Não pode quebrar nem produzir resultado: o form é rejeitado até um PMS ser digitado.
        await waitFor(() => expect(customPmsInput).toHaveFocus())
        expect(screen.getAllByText('Campo obrigatório.')).toHaveLength(1)
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()

        await user.type(customPmsInput, '9,5')
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
    }, 15000)

    it('auto-opens the next select after picking a value, not just focuses it', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))

        // Escolher uma cultivar deve abrir o select de padrão, não só focá-lo.
        await waitFor(() => expect(screen.getByRole('option', { name: 'Podium' })).toBeInTheDocument())
    }, 15000)

    it('offers the BRS-resolved standards when a BRS cultivar is selected, and the own-brand standards otherwise', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const ownCultivar = cultivar()
        const brsCultivar: CultivarResponse = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([ownCultivar, brsCultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([
            { ...ownCultivar, details: null },
            { ...brsCultivar, details: null },
        ])
        getStandardsMock.mockResolvedValue([{ id: 'revestida', name: 'Revestida', pms: {} }])
        getBrsStandardsMock.mockResolvedValue([
            { id: 'podium', name: 'Podium', pms: {} },
            { id: 'golden', name: 'Golden', pms: {} },
        ])

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: ownCultivar.name }))

        // Escolher uma cultivar abre sozinho o select de padrão, sem clique extra.
        expect(await screen.findByRole('option', { name: 'Revestida' })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Podium' })).not.toBeInTheDocument()
        await user.keyboard('{Escape}')

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: brsCultivar.name }))
        expect(await screen.findByRole('option', { name: 'Podium' })).toBeInTheDocument()
        expect(screen.getByRole('option', { name: 'Golden' })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Revestida' })).not.toBeInTheDocument()
    }, 15000)

    // Protege contra o id de padrão retido que apontava para nada após trocar de BRS e
    // era lido em silêncio como "Outro".
    it('clears the retained standard selection when switching between a BRS and non-BRS cultivar', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const ownCultivar = cultivar()
        const brsCultivar: CultivarResponse = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([ownCultivar, brsCultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([
            { ...ownCultivar, details: null },
            { ...brsCultivar, details: null },
        ])
        // Registrado para ownCultivar, então selecioná-la mostra a caixa somente leitura de PMS
        // conhecido, não a editável.
        getStandardsMock.mockResolvedValue([{ id: 'revestida', name: 'Revestida', pms: { [ownCultivar.id]: 22 } }])
        getBrsStandardsMock.mockResolvedValue([
            { id: 'podium', name: 'Podium', pms: {} },
            { id: 'golden', name: 'Golden', pms: {} },
        ])

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: ownCultivar.name }))
        await user.click(await screen.findByRole('option', { name: 'Revestida' }))

        expect(await screen.findByTestId('known-pms-input')).toBeInTheDocument()
        expect(screen.queryByTestId('custom-pms-input')).not.toBeInTheDocument()

        // Fecha antes o select de método aberto sozinho: o jsdom não tem layout, então o zag julga o
        // input tocado não focável e devolve o foco ao select, fechando a lista.
        await screen.findByRole('option', { name: 'A lanço' })
        await user.keyboard('{Escape}')
        await waitFor(() => expect(screen.getAllByRole('combobox')[2]).toHaveFocus())

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: brsCultivar.name }))

        // O select de padrão abre sozinho após a troca (o mesmo advanceOnSelect de toda escolha);
        // feche-o de forma determinística antes de verificar.
        await waitFor(() => expect(screen.getByRole('option', { name: 'Podium' })).toBeInTheDocument())
        await user.keyboard('{Escape}')

        // Uma seleção limpa mostra o ramo de PMS conhecido, não um campo personalizado obsoleto.
        expect(screen.queryByTestId('custom-pms-input')).not.toBeInTheDocument()
        expect(await screen.findByTestId('known-pms-input')).toBeInTheDocument()
    }, 15000)

    it('adds the current result to the comparison and keeps the form and the result card', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        // O formulário mantém os valores para o usuário ajustar um e adicionar de novo.
        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        // Sumir com o card jogava o form para o lado no desktop, e os números seguem corretos.
        expect(screen.getByText(/resultados da análise/i)).toBeInTheDocument()
        expect(screen.queryByTestId('stale-result-notice')).not.toBeInTheDocument()
    }, 15000)

    it('refuses to add the same result to the comparison twice', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))
        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        expect(await screen.findByText(/este cálculo já está na comparação/i)).toBeInTheDocument()
        expect(JSON.parse(sessionStorage.getItem('spv-calculator-comparisons') ?? '[]')).toHaveLength(1)
    }, 15000)

    it('clears every field when Clear form is pressed', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        await user.click(screen.getByRole('button', { name: /limpar formulário/i }))

        expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument()
    }, 15000)

    // Protege contra o skeleton que substituía o gatilho de padrão durante o carregamento, e o
    // avanço de foco atrasado o pulava e abria o select de método.
    it('keeps the standard select in the focus chain while its BRS-resolved options load', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const brsCultivar: CultivarResponse = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([brsCultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...brsCultivar, details: null }])
        // Nunca resolve durante o teste, então standardsLoading fica true tempo suficiente para
        // verificar o estado do gatilho de forma determinística.
        getBrsStandardsMock.mockReturnValue(new Promise<StandardWithPms[]>(() => {}))

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: brsCultivar.name }))

        // Cultivar, padrão, método: o gatilho de padrão não pode sumir durante o carregamento,
        // ou o focusNextField o pula.
        const combos = await waitFor(() => {
            const found = screen.getAllByRole('combobox')
            expect(found).toHaveLength(3)
            return found
        })
        const standardSelect = screen.getByRole('combobox', { name: 'Padrão' })
        expect(combos).toContain(standardSelect)
        await waitFor(() => expect(standardSelect).toHaveAttribute('aria-busy', 'true'))
    }, 15000)

    it('does not open the method select when a BRS cultivar starts a standards load', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        const brsCultivar: CultivarResponse = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([brsCultivar])
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...brsCultivar, details: null }])
        getBrsStandardsMock.mockReturnValue(new Promise<StandardWithPms[]>(() => {}))

        await loginAs('ABCD')

        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: brsCultivar.name }))

        // O avanço atrasado já rodou; o select de método tem de continuar fechado.
        await act(() => new Promise((r) => setTimeout(r, 150)))
        const method = screen.getByRole('combobox', { name: 'Método de plantio' })
        expect(method).toHaveAttribute('aria-expanded', 'false')
    }, 15000)
})

describe('SPVCalculator first load', () => {
    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
    })

    // Antes de as listas chegarem, "Nenhuma cultivar" e um "Outro" sozinho parecem a resposta final.
    it('says loading, not none, while the cultivars and the standards are still on their way', async () => {
        let resolveCultivars: (rows: CultivarResponse[]) => void = () => {}
        let resolveStandards: (rows: StandardWithPms[]) => void = () => {}
        getCultivarsMock.mockReturnValue(new Promise((resolve) => { resolveCultivars = resolve }))
        getCultivarsWithDetailsMock.mockReturnValue(new Promise(() => {}))
        getStandardsMock.mockReturnValue(new Promise((resolve) => { resolveStandards = resolve }))
        // Testes anteriores deixam linhas no IndexedDB falso; acerto de cache não é primeira carga.
        await deleteAllCultivars()
        await replaceAllStandards([], brand().id)
        const user = userEvent.setup()

        renderApp({ pathname: '/' })

        const [cultivarBox, standardSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })
        expect(standardSelect).toHaveAttribute('aria-busy', 'true')
        await user.click(cultivarBox)
        expect(await screen.findByText('Carregando cultivares…')).toBeInTheDocument()
        expect(screen.queryByText('Nenhuma cultivar encontrada')).not.toBeInTheDocument()

        await act(async () => {
            resolveStandards(standards())
            resolveCultivars([cultivar()])
        })
        await waitFor(() => expect(screen.getAllByRole('combobox')[1]).not.toHaveAttribute('aria-busy'))
    }, 15000)
})

describe('SPVCalculator inline required-field errors', () => {
    let create: MockInstance<typeof toaster.create>

    beforeEach(() => {
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    async function openCalculator() {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        await loginAs('ABCD')
        const user = userEvent.setup()
        const [cultivarSelect] = await waitFor(() => {
            const combos = screen.getAllByRole('combobox')
            expect(combos).toHaveLength(3)
            return combos
        })
        // O login dispara o próprio toast de boas-vindas; só conta o que o Calcular dispara.
        create.mockClear()
        return { user, cultivarSelect }
    }

    it('Calculate on an empty form marks every field and focuses the cultivar', async () => {
        const { user, cultivarSelect } = await openCalculator()

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        expect(create).not.toHaveBeenCalled()
        // Cultivar, padrão, método, depois pureza, viabilidade, pegamento, kg/ha e preço.
        expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(8)
        await waitFor(() => expect(cultivarSelect).toHaveFocus())
    }, 15000)

    it('focus lands on the first invalid field in form order', async () => {
        const { user, cultivarSelect } = await openCalculator()

        await user.click(cultivarSelect)
        await user.click(await screen.findByRole('option', { name: cultivar().name }))
        await user.click(await screen.findByRole('option', { name: 'Podium' }))
        await user.click(await screen.findByRole('option', { name: 'A lanço' }))

        const [purityInput, , germinationInput, weightInput] = screen
            .getAllByRole('textbox')
            .filter(el => el.getAttribute('data-testid') !== 'known-pms-input')
        await user.type(purityInput, '99')
        await user.type(germinationInput, '85')
        await user.type(weightInput, '15')

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        await waitFor(() => expect(screen.getByLabelText(/Viabilidade/)).toHaveFocus())
        expect(screen.getAllByText('Campo obrigatório.')).toHaveLength(2)
        expect(create).not.toHaveBeenCalled()
    }, 15000)

    // O resultado aparece ao lado ou abaixo do form, fora da posição de leitura, então é falado.
    it('announces the headline result through a live region', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        await waitFor(() => expect(screen.getAllByRole('status').map((el) => el.textContent))
            .toContainEqual(expect.stringMatching(/^Resultado calculado\. Sementes puras viáveis \/ (m²|m linear): \S+$/)))
    }, 15000)

    it('offers the install toast after a successful calculation, never after a rejected one', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        expect(maybeOfferInstallMock).toHaveBeenCalledTimes(1)

        await user.clear(screen.getByLabelText(/Viabilidade/))
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        await screen.findAllByText('Campo obrigatório.')
        expect(maybeOfferInstallMock).toHaveBeenCalledTimes(1)
    }, 15000)

    it('errors clear once a valid calculation runs', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        // Um resultado na tela veio de uma execução válida; quebra o form e falha uma vez.
        await user.clear(screen.getByLabelText(/Viabilidade/))
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(1)

        await user.type(screen.getByLabelText(/Viabilidade/), '90')
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        expect(screen.queryByText('Campo obrigatório.')).not.toBeInTheDocument()
    }, 15000)
})

function LocationProbe() {
    const location = useLocation()
    return <output data-testid="router-state">{JSON.stringify(location.state)}</output>
}

describe('SPVCalculator load channel', () => {
    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
    })

    it('applies a cultivar load once and leaves no state behind to reapply after a reload', async () => {
        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'cultivar', cultivarName: cultivar().name } } },
            {},
            <LocationProbe />,
        )

        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        // O history.state sobrevive a um reload, então a entrada não pode continuar com o load.
        await waitFor(() => expect(screen.getByTestId('router-state')).toHaveTextContent('null'))
    }, 15000)

    it('keeps other fields and resets the standard when the BRS status flips', async () => {
        const brs = { ...cultivar(), id: 'cultivar-brs', name: 'BRS Zuri', is_brs: true }
        getCultivarsMock.mockResolvedValue([cultivar(), brs])
        getCultivarsWithDetailsMock.mockResolvedValue([cultivar(), brs].map((c) => ({ ...c, details: null })))
        const held: FormState = {
            cultivarName: cultivar().name,
            cultivarStandard: 'podium',
            customPMS: null,
            plantationMethod: 'throw',
            plantationLineSpacing: '',
            purityPoint: '99',
            viability: '90',
            germination: '85',
            weightPerHectare: '15',
            pricePerKg: '25',
            quantityMode: 'weight',
            plantTarget: '',
        }
        sessionStorage.setItem('spv-calculator-form', JSON.stringify(held))
        sessionStorage.setItem('spv-calculator-result', JSON.stringify(calculateResults(held, cultivar(), standards(), 'pt')))

        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'cultivar', cultivarName: brs.name } } },
            {},
            <LocationProbe />,
        )

        expect(await screen.findByDisplayValue(brs.name)).toBeInTheDocument()
        expect(screen.getByDisplayValue('99')).toBeInTheDocument()
        expect(screen.queryByDisplayValue('Podium')).not.toBeInTheDocument()
        // O resultado guardado é de outra cultivar: fica à vista, mas marcado como desatualizado.
        expect(screen.getByTestId('stale-result-notice')).toBeInTheDocument()
    }, 15000)

    it('ignores a malformed load instead of throwing', async () => {
        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'cultivar', cultivarName: 7 } } },
            {},
            <LocationProbe />,
        )

        expect(await screen.findByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
        expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument()
    }, 15000)
})

describe('SPVCalculator comparison hint, clear with undo and PDF delivery', () => {
    let create: MockInstance<typeof toaster.create>

    beforeEach(() => {
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    const numericInputs = () =>
        screen.getAllByRole('textbox').filter(el => el.getAttribute('data-testid') !== 'known-pms-input')

    it('first add shows the compare hint', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        create.mockClear()

        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({
                title: 'Adicionado. Altere um campo e calcule de novo para comparar.',
                duration: 6000,
            }),
        )
    }, 15000)

    it('second add keeps the short toast and navigates to the comparison', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        const price = numericInputs()[4]
        await user.clear(price)
        await user.type(price, '30')
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        await waitFor(() => expect(screen.getByText('Resultados da análise')).toBeInTheDocument())
        create.mockClear()
        await user.click(screen.getByRole('button', { name: /adicionar à comparação/i }))

        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ title: 'Cálculo adicionado à comparação' }),
        )
        expect(await screen.findByText('Comparação de cálculos')).toBeInTheDocument()
    }, 20000)

    it('Limpar formulário leaves an empty form without errors', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        await user.click(screen.getByRole('button', { name: /limpar formulário/i }))

        await waitFor(() => expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument())
        expect(screen.queryByText('Campo obrigatório.')).not.toBeInTheDocument()
    }, 20000)

    it('Limpar formulário offers undo that restores form, result and area', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)
        await user.type(screen.getByLabelText(/^Área/), '10')
        create.mockClear()

        await user.click(screen.getByRole('button', { name: /limpar formulário/i }))

        expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument()
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
        const undoCall = create.mock.calls.find(([options]) => options.action)
        expect(undoCall?.[0]).toEqual(
            expect.objectContaining({ title: 'Formulário limpo', duration: 6000, action: expect.objectContaining({ label: 'Desfazer' }) }),
        )

        act(() => undoCall![0].action!.onClick())

        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        expect(screen.getByText('Resultados da análise')).toBeInTheDocument()
        expect(screen.getByLabelText(/^Área/)).toHaveValue('10')
    }, 20000)

    it('a delivered PDF keeps the form and the result', async () => {
        const user = userEvent.setup()
        await loginFillAndCalculate(user)

        // As duas esperas são trabalho assíncrono real (um módulo lazy, depois o build do PDF),
        // que um runner carregado estica além do padrão de 1000ms do findBy.
        await user.click(await screen.findByRole('button', { name: 'Gerar PDF' }, { timeout: 10000 }))
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: 'Gerar relatório' }))
        await user.click(await screen.findByRole('button', { name: 'Baixar' }, { timeout: 10000 }))
        await waitFor(() => expect(downloadFileMock).toHaveBeenCalledTimes(1))

        await act(() => new Promise((r) => setTimeout(r, 50)))
        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        expect(screen.getByText('Resultados da análise')).toBeInTheDocument()
    }, 20000)
})

describe('SPVCalculator edit from the comparison', () => {
    let create: MockInstance<typeof toaster.create>
    const COMPARISONS_KEY = 'spv-calculator-comparisons'

    const entryForm = (): FormState => ({
        cultivarName: cultivar().name,
        cultivarStandard: 'podium',
        customPMS: null,
        plantationMethod: 'throw',
        plantationLineSpacing: '',
        purityPoint: '99',
        viability: '90',
        germination: '85',
        weightPerHectare: '15',
        pricePerKg: '25',
        quantityMode: 'weight',
        plantTarget: '',
    })

    const entry = (id: string, areaHa?: string) => ({
        id,
        addedAt: 1,
        cultivarName: cultivar().name,
        standardName: 'Podium',
        form: entryForm(),
        result: calculateResults(entryForm(), cultivar(), standards(), 'pt'),
        ...(areaHa ? { areaHa } : {}),
    })

    const storedIds = () =>
        (JSON.parse(sessionStorage.getItem(COMPARISONS_KEY) ?? '[]') as { id: string }[]).map((e) => e.id)

    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
        sessionStorage.setItem(COMPARISONS_KEY, JSON.stringify([entry('a', '12'), entry('b')]))
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    const renderEdit = (entryId: string) =>
        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'edit', entryId } } },
            {},
            <LocationProbe />,
        )

    it('moves the entry into the calculator, recalculates and takes it off the comparison', async () => {
        renderEdit('a')

        expect(await screen.findByText('Resultados da análise')).toBeInTheDocument()
        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        expect(screen.getByLabelText(/^Área/)).toHaveValue('12')
        await waitFor(() => expect(storedIds()).toEqual(['b']))
        expect(create).toHaveBeenCalledWith(
            expect.objectContaining({ title: 'Cálculo movido para a calculadora', duration: 6000 }),
        )
        await waitFor(() => expect(screen.getByTestId('router-state')).toHaveTextContent('null'))
    }, 20000)

    it('undo puts the entry back at its index and restores the calculator', async () => {
        renderEdit('a')
        await screen.findByText('Resultados da análise')
        await waitFor(() => expect(storedIds()).toEqual(['b']))
        const undoCall = create.mock.calls.find(([options]) => options.action)

        act(() => undoCall![0].action!.onClick())

        await waitFor(() => expect(storedIds()).toEqual(['a', 'b']))
        // O combobox reabastece o input num efeito depois que o estado do form muda.
        await waitFor(() => expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument())
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
    }, 20000)

    it('an edit whose id is gone does nothing', async () => {
        renderEdit('missing')

        expect(await screen.findByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
        await waitFor(() => expect(screen.getByTestId('router-state')).toHaveTextContent('null'))
        expect(storedIds()).toEqual(['a', 'b'])
        expect(screen.queryByDisplayValue(cultivar().name)).not.toBeInTheDocument()
        expect(create).not.toHaveBeenCalledWith(expect.objectContaining({ action: expect.anything() }))
    }, 20000)
})

describe('SPVCalculator restore from the history', () => {
    let create: MockInstance<typeof toaster.create>

    const restoredForm = (): FormState => ({
        cultivarName: cultivar().name,
        cultivarStandard: 'podium',
        customPMS: null,
        plantationMethod: 'throw',
        plantationLineSpacing: '',
        purityPoint: '99',
        viability: '90',
        germination: '85',
        weightPerHectare: '15',
        pricePerKg: '25',
        quantityMode: 'weight',
        plantTarget: '',
    })

    const renderRestore = () =>
        renderApp(
            { pathname: '/', state: { calculatorLoad: { kind: 'restore', historyId: 'h1', form: restoredForm(), areaHa: '12' } } },
            {},
            <LocationProbe />,
        )

    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
        create = vi.spyOn(toaster, 'create')
    })

    afterEach(() => {
        create.mockRestore()
    })

    it('on a clean form recalculates, fills the area, scrolls to the result and shows no toast', async () => {
        const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
        renderRestore()

        expect(await screen.findByText('Resultados da análise')).toBeInTheDocument()
        expect(await screen.findByDisplayValue(cultivar().name)).toBeInTheDocument()
        expect(screen.getByLabelText(/^Área/)).toHaveValue('12')
        await waitFor(() => expect(scroll).toHaveBeenCalled())
        // Nada focado: um teclado aberto cobriria o resultado que o usuário veio ler.
        expect(document.activeElement).toBe(document.body)
        expect(create).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Cálculo restaurado' }))
        await waitFor(() => expect(screen.getByTestId('router-state')).toHaveTextContent('null'))
        scroll.mockRestore()
    }, 20000)

    it('on a form with input offers undo, and undo brings the earlier form back', async () => {
        const held = { ...restoredForm(), purityPoint: '80', pricePerKg: '31' }
        sessionStorage.setItem('spv-calculator-form', JSON.stringify(held))
        renderRestore()

        await screen.findByText('Resultados da análise')
        await waitFor(() =>
            expect(create).toHaveBeenCalledWith(
                expect.objectContaining({ title: 'Cálculo restaurado', action: expect.objectContaining({ label: 'Desfazer' }) }),
            ),
        )
        const undoCall = create.mock.calls.find(([options]) => options.title === 'Cálculo restaurado')

        act(() => undoCall![0].action!.onClick())

        await waitFor(() => expect(screen.getByDisplayValue('80')).toBeInTheDocument())
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
    }, 20000)
})

describe('SPVCalculator reverse calculation', () => {
    const FORM_KEY = 'spv-calculator-form'

    // PMS 200 é digitado ("Outro"), então os números batem com o exemplo resolvido da fórmula.
    const targetForm = (overrides: Partial<FormState> = {}): FormState => ({
        cultivarName: cultivar().name,
        cultivarStandard: 'other',
        customPMS: '200',
        plantationMethod: 'throw',
        plantationLineSpacing: '',
        purityPoint: '98',
        viability: '90',
        germination: '85',
        weightPerHectare: '',
        pricePerKg: '25',
        quantityMode: 'target',
        plantTarget: '30',
        ...overrides,
    })

    const seed = (form: object) => sessionStorage.setItem(FORM_KEY, JSON.stringify(form))
    const storedForm = () => JSON.parse(sessionStorage.getItem(FORM_KEY) ?? '{}') as FormState

    beforeEach(() => {
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
    })

    async function calculate(user: ReturnType<typeof userEvent.setup>) {
        // O input mostra o nome semeado antes de a lista carregar, e Calcular nada faz até ela
        // chegar: uma opção na lista é o sinal de que chegou.
        await user.click(await screen.findByDisplayValue(cultivar().name))
        await screen.findByRole('option', { name: cultivar().name })
        await user.keyboard('{Escape}')
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
    }

    it('target mode computes kg/ha, writes it into the form and leads the result with it', async () => {
        seed(targetForm())
        renderApp('/')
        const user = userEvent.setup()

        await calculate(user)

        expect(await screen.findByText('Quantidade necessária: 80,1 kg/ha')).toBeInTheDocument()
        await waitFor(() => expect(storedForm().weightPerHectare).toBe('80,1'))
    }, 15000)

    it('swaps the kg/ha field for the target field in target mode', async () => {
        seed(targetForm())
        renderApp('/')

        expect(await screen.findByLabelText('Plantas estabelecidas / m²')).toHaveValue('30')
        expect(screen.queryByLabelText('kg por hectare')).not.toBeInTheDocument()
        expect(screen.getByRole('radio', { name: /Meta de plantas/ })).toBeChecked()
    }, 15000)

    it('inline changes the target label to per linear metre', async () => {
        seed(targetForm({ plantationMethod: 'inline', plantationLineSpacing: '50' }))
        renderApp('/')

        expect(await screen.findByLabelText('Plantas estabelecidas / m linear')).toBeInTheDocument()
    }, 15000)

    it('switching mode marks the result stale, in place, until recalculated', async () => {
        seed(targetForm())
        renderApp('/')
        const user = userEvent.setup()
        await calculate(user)
        await screen.findByText('Quantidade necessária: 80,1 kg/ha')

        await user.click(screen.getByText('Quantidade (kg/ha)'))

        expect(await screen.findByTestId('stale-result-notice')).toBeInTheDocument()
        expect(screen.getByTestId('result-content')).toHaveAttribute('inert')
        expect(screen.getByLabelText('kg por hectare')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Recalcular' }))

        await waitFor(() => expect(screen.queryByTestId('stale-result-notice')).not.toBeInTheDocument())
        expect(screen.getByTestId('result-content')).not.toHaveAttribute('inert')
    }, 15000)

    it('clearing the form drops a stale result too', async () => {
        seed(targetForm())
        renderApp('/')
        const user = userEvent.setup()
        await calculate(user)
        await screen.findByText('Quantidade necessária: 80,1 kg/ha')
        await user.click(screen.getByText('Quantidade (kg/ha)'))
        await screen.findByTestId('stale-result-notice')

        await user.click(screen.getByRole('button', { name: 'Limpar formulário' }))

        await waitFor(() => expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument())
    }, 15000)

    it('Calculate in target mode with blank purity marks purity and focuses it', async () => {
        seed(targetForm({ purityPoint: '' }))
        renderApp('/')
        const user = userEvent.setup()

        await calculate(user)

        expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(1)
        await waitFor(() => expect(screen.getByLabelText(/Ponto de pureza/)).toHaveFocus())
        expect(screen.queryByText('Resultados da análise')).not.toBeInTheDocument()
    }, 15000)

    it('a blank target is marked, not the hidden kg/ha', async () => {
        seed(targetForm({ plantTarget: '' }))
        renderApp('/')
        const user = userEvent.setup()

        await calculate(user)

        expect(await screen.findAllByText('Campo obrigatório.')).toHaveLength(1)
        await waitFor(() => expect(screen.getByLabelText('Plantas estabelecidas / m²')).toHaveFocus())
    }, 15000)

    it('a form cached before the feature opens in kg/ha mode', async () => {
        const { quantityMode, plantTarget, ...cached } = targetForm({ weightPerHectare: '15' })
        void quantityMode
        void plantTarget
        seed(cached)
        renderApp('/')

        expect(await screen.findByLabelText('kg por hectare')).toHaveValue('15')
        expect(screen.getByRole('radio', { name: 'Quantidade (kg/ha)' })).toBeChecked()
    }, 15000)
})

describe('SPVCalculator on a desktop window', () => {
    let restoreWindow: () => void
    let scrollIntoView: MockInstance<Element['scrollIntoView']>

    const readyForm = (overrides: Partial<FormState> = {}): FormState => ({
        cultivarName: cultivar().name,
        cultivarStandard: 'other',
        customPMS: '200',
        plantationMethod: 'throw',
        plantationLineSpacing: '',
        purityPoint: '98',
        viability: '90',
        germination: '85',
        weightPerHectare: '15',
        pricePerKg: '25',
        quantityMode: 'weight',
        plantTarget: '',
        ...overrides,
    })

    beforeEach(() => {
        restoreWindow = stubWideWindow()
        scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
        acceptLegalTerms()
        localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(brand()))
        sessionStorage.setItem('spv-calculator-form', JSON.stringify(readyForm()))
    })

    afterEach(() => {
        scrollIntoView.mockRestore()
        restoreWindow()
    })

    const pane = () => screen.findByRole('region', { name: 'Resultados da análise' })

    // Calcular nada faz até a lista chegar; uma opção na lista é o sinal de que chegou.
    async function openReady() {
        renderApp('/')
        const user = userEvent.setup()
        await user.click(await screen.findByDisplayValue(cultivar().name))
        await screen.findByRole('option', { name: cultivar().name })
        await user.keyboard('{Escape}')
        return user
    }

    it('groups the form in the order a lot is described', async () => {
        renderApp('/')

        await pane()
        expect(screen.getAllByRole('group', { name: /^(Produto|Lote|Plantio)$/ })
            .map((group) => within(group).getByRole('heading').textContent)).toEqual(['Produto', 'Lote', 'Plantio'])
        const lot = screen.getByRole('group', { name: 'Lote' })
        expect(within(lot).getAllByRole('textbox')).toHaveLength(3)
        expect(within(screen.getByRole('group', { name: 'Plantio' })).getByLabelText('kg por hectare')).toBeInTheDocument()
    }, 15000)

    it('holds the results pane, and Calculate in it, before the first calculation', async () => {
        renderApp('/')

        const results = await pane()
        expect(within(results).getByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: 'Calcular resultados' })).toHaveLength(1)
    }, 15000)

    it('shows the shape of the result before there is one, and keeps the area typed into it', async () => {
        const user = await openReady()

        const results = within(await pane())
        const labels = ['Sementes puras viáveis / m²', 'Plantas estabelecidas / m²', 'Investimento / ha']
        labels.forEach((label) => expect(results.getByText(label)).toBeInTheDocument())
        expect(results.getAllByText('—')).toHaveLength(3)

        await user.type(results.getByLabelText('Área (ha)'), '100')
        await user.click(results.getByRole('button', { name: 'Calcular resultados' }))

        expect(await results.findByText('Total de sementes')).toBeInTheDocument()
        expect(results.queryByText('—')).not.toBeInTheDocument()
        labels.forEach((label) => expect(results.getByText(label)).toBeInTheDocument())
        expect(results.getByLabelText('Área (ha)')).toHaveValue('100')
    }, 15000)

    it('clears an area typed into an otherwise untouched form', async () => {
        const user = userEvent.setup()
        sessionStorage.clear()
        renderApp('/')
        const area = within(await pane()).getByLabelText('Área (ha)')

        await user.type(area, '100')
        await user.click(screen.getByRole('button', { name: 'Limpar formulário' }))

        await waitFor(() => expect(area).toHaveValue(''))
    }, 15000)

    it('keeps the pane title a heading once there is a result', async () => {
        const user = await openReady()
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        const results = within(await pane())
        await results.findByRole('button', { name: /Adicionar à comparação/ })
        expect(results.getByRole('heading', { name: 'Resultados da análise' })).toBeInTheDocument()
    }, 15000)

    it('names the quantity mode in the row it shares with the planting method', async () => {
        renderApp('/')

        await pane()
        expect(within(screen.getByRole('group', { name: 'Plantio' })).getByText('Como informar a quantidade')).toBeInTheDocument()
    }, 15000)

    it('calculates from the pane without moving the page, and still announces the result', async () => {
        const user = await openReady()
        scrollIntoView.mockClear()

        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))

        expect(await screen.findByTestId('result-content')).toBeInTheDocument()
        expect(within(await pane()).getByTestId('result-content')).toBeInTheDocument()
        await waitFor(() => expect(screen.getAllByRole('status').map((el) => el.textContent))
            .toContainEqual(expect.stringMatching(/^Resultado calculado\./)))
        expect(scrollIntoView.mock.contexts).not.toContain(await pane())
    }, 15000)

    // O Enter do último campo envia pelo botão dono do form; o user-event só procura botões
    // dentro dele, então o Enter em si é verificado no Chromium.
    it('keeps the pane button as the submit button of the form, calculating and recalculating', async () => {
        const user = await openReady()
        const form = screen.getByLabelText(/Preço por kg/).closest('form')
        const calculate = screen.getByRole<HTMLButtonElement>('button', { name: 'Calcular resultados' })
        expect(calculate.form).toBe(form)
        await user.click(calculate)
        await screen.findByTestId('result-content')

        await user.type(screen.getByLabelText(/Preço por kg/), '9')
        const recalculate = await screen.findByRole<HTMLButtonElement>('button', { name: 'Recalcular' })
        expect(recalculate.form).toBe(form)
        await user.click(recalculate)

        await waitFor(() => expect(screen.queryByTestId('stale-result-notice')).not.toBeInTheDocument())
    }, 15000)

    it('goes back to the empty pane when the form is cleared', async () => {
        const user = await openReady()
        await user.click(screen.getByRole('button', { name: 'Calcular resultados' }))
        await screen.findByTestId('result-content')

        await user.click(screen.getByRole('button', { name: 'Limpar formulário' }))

        await waitFor(() => expect(screen.queryByTestId('result-content')).not.toBeInTheDocument())
        expect(within(await pane()).getByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
    }, 15000)
})
