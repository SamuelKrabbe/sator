import { render, screen, fireEvent, waitFor } from '@/test/utils'
import { vi } from 'vitest'
import { toaster } from '@/components/ui'
import { 
  type FormState, 
  type Result,
  SPVCalculator
} from '@/features/calculator'

vi.mock('@/components/ui/toaster', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/components/ui/toaster')>()
    return {
        ...actual,
        toaster: { create: vi.fn() },
    }
})

vi.mock('@/features/calculator/hooks/useSpvCalculator', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/calculator/hooks/useSpvCalculator')>()
    return {
        ...actual,
        useSPVCalculator: vi.fn(() => ({
            form: baseForm,
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: false,
        })),
    }
})

vi.mock('@/components/SPVResult', () => ({
    default: ({ method }: { method: string }) => (
        <div data-testid="spv-result" data-method={method}>Result</div>
    )
}))

vi.mock('@/features/calculator/utils/spvCalculations', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/calculator/utils/spvCalculations')>()
    return { ...actual, isFormValid: vi.fn() }
})

import { isFormValid, useSPVCalculator } from '@/features/calculator'

const mockProps = {
    onResultChange: vi.fn(),
    onFormStateChange: vi.fn(),
    onAreaResultChange: vi.fn(),
}

const baseForm: FormState = {
    cultivarName: '',
    cultivarLine: '',
    customPMS: null,
    plantationMethod: '',
    plantationLineSpacing: '',
    purityPoint: '',
    viability: '',
    germination: '',
    weightPerHectare: '',
    pricePerKg: '',
}

const baseResult: Result = {
    pureAndViableSeedsPerM2: '',
    pureAndViableSeedsPerLinearM: '',
    establishedPlantsPerM2: '',
    establishedPlantsPerLinearM: '',
    investmentPerHectare: '',
}

beforeEach(() => {
    vi.clearAllMocks()
})

// --- Rendering ---

describe('SPVCalculator - Rendering', () => {
    test('renders the calculate button', () => {
        render(<SPVCalculator {...mockProps} />)
        expect(screen.getByText('Calcular Resultados')).toBeInTheDocument()
    })

    test('does not render line spacing input when method is not inline', () => {
        render(<SPVCalculator {...mockProps} />)
        expect(screen.queryByTestId('line-spacing-input')).not.toBeInTheDocument()
    })

    test('renders line spacing input when isInline is true', () => {
        vi.mocked(useSPVCalculator).mockReturnValueOnce({
            form: { ...baseForm, plantationMethod: 'inline' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: true,
        })
        render(<SPVCalculator {...mockProps} />)
        expect(screen.getByText('Espaçamento entre linhas (cm)')).toBeInTheDocument()
        expect(screen.getByTestId('line-spacing-input')).toBeInTheDocument()
    })

    test('does not render custom PMS input when cultivarLine is not other', () => {
        render(<SPVCalculator {...mockProps} />)
        expect(screen.queryByTestId('custom-pms-input')).not.toBeInTheDocument()
    })

    test('renders custom PMS input when cultivarLine is other', () => {
        vi.mocked(useSPVCalculator).mockReturnValueOnce({
            form: { ...baseForm, cultivarLine: 'other', customPMS: '' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: false,
        })
        render(<SPVCalculator {...mockProps} />)
        expect(screen.getByText('PMS (g)')).toBeInTheDocument()
        expect(screen.getByTestId('custom-pms-input')).toBeInTheDocument()
    })

    test('result section is not rendered when result is null', () => {
        render(<SPVCalculator {...mockProps} />)
        expect(screen.queryByTestId('spv-result')).not.toBeInTheDocument()
    })

    test('renders result section when result is available', () => {
        vi.mocked(useSPVCalculator).mockReturnValueOnce({
            form: { ...baseForm, cultivarName: 'A', cultivarLine: 'podium', plantationMethod: 'throw' },
            result: { ...baseResult },
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(() => ({ ...baseResult })),
            isInline: false,
        })
        render(<SPVCalculator {...mockProps} />)
        expect(screen.getByTestId('spv-result')).toBeInTheDocument()
    })
})

// --- Validation ---

describe('SPVCalculator - Validation', () => {
    beforeEach(() => {
        vi.mocked(isFormValid).mockReturnValue(false)
    })

    test('shows warning toast when form is empty on calculate', () => {
        render(<SPVCalculator {...mockProps} />)
        fireEvent.click(screen.getByText('Calcular Resultados'))
        expect(toaster.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }))
    })

    test('does not call calculate when form is invalid', () => {
        const mockCalculate = vi.fn()
        vi.mocked(useSPVCalculator).mockReturnValueOnce({
            form: baseForm,
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: mockCalculate,
            isInline: false,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.click(screen.getByText('Calcular Resultados'))
        expect(mockCalculate).not.toHaveBeenCalled()
    })

    test('does not call onResultChange with a result when form is invalid', () => {
        render(<SPVCalculator {...mockProps} />)
        fireEvent.click(screen.getByText('Calcular Resultados'))
        expect(mockProps.onResultChange).not.toHaveBeenCalledWith(expect.any(Object))
    })
})

// --- Callbacks ---

describe('SPVCalculator - Callbacks', () => {
    beforeEach(() => {
        vi.mocked(isFormValid).mockReturnValue(true)
    })

    test('calls onResultChange with null when a field changes', () => {
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, cultivarName: 'A', cultivarLine: 'podium', plantationMethod: 'inline' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: true,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('line-spacing-input'), { target: { value: '20' } })
        expect(mockProps.onResultChange).toHaveBeenCalledWith(null)
    })

    test('calls onFormStateChange when a field changes', () => {
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, cultivarName: 'A', cultivarLine: 'podium', plantationMethod: 'inline' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: true,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('line-spacing-input'), { target: { value: '30' } })
        expect(mockProps.onFormStateChange).toHaveBeenCalled()
    })

    test('calls onAreaResultChange with null when a field changes', () => {
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, cultivarName: 'A', cultivarLine: 'podium', plantationMethod: 'inline' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: true,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('line-spacing-input'), { target: { value: '20' } })
        expect(mockProps.onAreaResultChange).toHaveBeenCalledWith(null)
    })

    test('calls onResultChange and onFormStateChange with values after valid calculation', async () => {
        const fakeResult: Result = { ...baseResult }
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, cultivarName: 'A', cultivarLine: 'podium', plantationMethod: 'throw' },
            result: fakeResult,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(() => fakeResult),
            isInline: false,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.click(screen.getByText('Calcular Resultados'))
        await waitFor(() => {
            expect(mockProps.onResultChange).toHaveBeenCalledWith(fakeResult)
            expect(mockProps.onFormStateChange).toHaveBeenCalled()
        })
    })

    test('resets onAreaResultChange to null on new calculation', async () => {
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, cultivarName: 'A', cultivarLine: 'podium', plantationMethod: 'throw' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(() => ({ ...baseResult })),
            isInline: false,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.click(screen.getByText('Calcular Resultados'))
        await waitFor(() => {
            expect(mockProps.onAreaResultChange).toHaveBeenCalledWith(null)
        })
    })

    test('calls onResultChange with null when calculate returns undefined', async () => {
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, cultivarName: 'A', cultivarLine: 'podium', plantationMethod: 'throw' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(() => undefined),
            isInline: false,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.click(screen.getByText('Calcular Resultados'))
        await waitFor(() => {
            expect(mockProps.onResultChange).toHaveBeenCalledWith(null)
        })
    })
})

// --- Line spacing input ---

describe('SPVCalculator - Line spacing input', () => {
    beforeEach(() => {
        vi.mocked(isFormValid).mockReturnValue(false)
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, plantationMethod: 'inline' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: true,
        })
    })

    test('accepts valid decimal input with dot', () => {
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('line-spacing-input'), { target: { value: '17.5' } })
        expect(mockProps.onResultChange).toHaveBeenCalledWith(null)
    })

    test('accepts valid decimal input with comma', () => {
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('line-spacing-input'), { target: { value: '17,5' } })
        expect(mockProps.onResultChange).toHaveBeenCalledWith(null)
    })

    test('rejects invalid characters in line spacing input', () => {
        const setForm = vi.fn()
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, plantationMethod: 'inline' },
            result: null,
            setForm,
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: true,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('line-spacing-input'), { target: { value: 'abc' } })
        expect(setForm).not.toHaveBeenCalled()
    })

    test('accepts empty string in line spacing input', () => {
        const setForm = vi.fn()
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, plantationMethod: 'inline', plantationLineSpacing: '20' },
            result: null,
            setForm,
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: true,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('line-spacing-input'), { target: { value: '' } })
        expect(setForm).toHaveBeenCalled()
    })
})

// --- Custom PMS input ---

describe('SPVCalculator - Custom PMS input', () => {
    beforeEach(() => {
        vi.mocked(isFormValid).mockReturnValue(false)
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, cultivarLine: 'other', customPMS: '' },
            result: null,
            setForm: vi.fn(),
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: false,
        })
    })

    test('accepts valid decimal input with dot', () => {
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('custom-pms-input'), { target: { value: '3.5' } })
        expect(mockProps.onResultChange).toHaveBeenCalledWith(null)
    })

    test('accepts valid decimal input with comma', () => {
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('custom-pms-input'), { target: { value: '3,5' } })
        expect(mockProps.onResultChange).toHaveBeenCalledWith(null)
    })

    test('rejects invalid characters', () => {
        const setForm = vi.fn()
        vi.mocked(useSPVCalculator).mockReturnValue({
            form: { ...baseForm, cultivarLine: 'other', customPMS: '' },
            result: null,
            setForm,
            setResult: vi.fn(),
            calculate: vi.fn(),
            isInline: false,
        })
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('custom-pms-input'), { target: { value: 'abc' } })
        expect(setForm).not.toHaveBeenCalled()
    })

    test('resets onAreaResultChange to null when PMS changes', () => {
        render(<SPVCalculator {...mockProps} />)
        fireEvent.change(screen.getByTestId('custom-pms-input'), { target: { value: '4' } })
        expect(mockProps.onAreaResultChange).toHaveBeenCalledWith(null)
    })
})

// --- Toast content ---

describe('SPVCalculator - Toast details', () => {
    beforeEach(() => {
        vi.mocked(isFormValid).mockReturnValue(false)
    })

    test('toast has closable and duration properties', () => {
        render(<SPVCalculator {...mockProps} />)
        fireEvent.click(screen.getByText('Calcular Resultados'))
        expect(toaster.create).toHaveBeenCalledWith(expect.objectContaining({
            closable: true,
            duration: 3000,
        }))
    })
})
