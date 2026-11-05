import { describe, expect, it } from 'vitest'
import { buildCalculationTrace } from './calculationTrace'
import { computeRawResults } from './spvCalculations'
import type { ComparisonEntry, FormState } from '@/features/calculator'

const form: FormState = {
  cultivarName: 'Marandu',
  cultivarStandard: 'std-1',
  customPMS: null,
  plantationMethod: 'throw',
  plantationLineSpacing: '',
  purityPoint: '90',
  viability: '80',
  germination: '70',
  weightPerHectare: '10',
  pricePerKg: '25',
  quantityMode: 'weight',
  plantTarget: '',
}

// "239.757" de volta a 239757: parseNumber leria esse ponto como separador decimal.
const ptBR = (value: string) => Number(value.replace(/\./g, '').replace(',', '.'))

const entry = (overrides: Partial<ComparisonEntry> = {}): ComparisonEntry => ({
  id: 'entry-1',
  addedAt: 0,
  cultivarName: 'Marandu',
  standardName: 'Padrão',
  form,
  result: { ...computeRawResults(form, 8, 'pt'), pms: '8' } as unknown as ComparisonEntry['result'],
  ...overrides,
})

describe('buildCalculationTrace', () => {
  it('restates every input the derivation consumes', () => {
    const trace = buildCalculationTrace(entry(), 'pt-BR', 'pt')
    expect(trace.inputs.map((i) => i.labelKey)).toEqual([
      'calculator.pmsLabel',
      'calculator.purityLabel',
      'calculator.viabilityLabel',
      'calculator.germinationLabel',
      'calculator.weightPerHectareLabel',
      'trace.pricePerKg',
    ])
  })

  it('ends each step at the value computeRawResults produces', () => {
    const raw = computeRawResults(form, 8, 'pt')
    const trace = buildCalculationTrace(entry(), 'pt-BR', 'pt')

    const plantsPerM2 = trace.steps.find((s) => s.labelKey === 'trace.plantsPerM2')
    expect(plantsPerM2?.value).toBe(raw.establishedPlantsPerM2.toLocaleString('pt-BR', { maximumFractionDigits: 1 }))

    const investment = trace.steps.find((s) => s.labelKey === 'trace.investmentPerHectare')
    expect(investment?.value).toBe(
      raw.investmentPerHectare.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    )
  })

  it('prints a hectare line that reproduces its own total on paper', () => {
    // Propositalmente não redondo: com uma casa o operando saía como "24" enquanto o total
    // ficava 239.757.
    const messy: FormState = { ...form, purityPoint: '89.7', viability: '83', germination: '61.3', weightPerHectare: '9.4' }
    const trace = buildCalculationTrace(
      entry({ form: messy, result: { ...computeRawResults(messy, 7.3, 'pt'), pms: '7.3' } as unknown as ComparisonEntry['result'] }),
      'pt-BR',
      'pt',
    )

    const hectare = trace.steps.find((s) => s.labelKey === 'trace.plantsPerHectare')
    const [perM2, factor] = hectare!.expression.split(' × ').map(ptBR)
    expect(factor).toBe(10000)
    expect(perM2 * factor).toBe(ptBR(hectare!.value))
  })

  it('keeps money at two decimals so a column of costs lines up', () => {
    const trace = buildCalculationTrace(entry(), 'pt-BR', 'pt')
    const cost = trace.steps.find((s) => s.labelKey === 'trace.costPerThousandPlants')

    // 250 ÷ 630.000 × 1.000: a ordem da linguagem comum, não a ÷ (b ÷ c).
    expect(cost?.expression).toBe('(250,00 ÷ 630.000) × 1.000')
    expect(cost?.value).toBe('0,40')
    expect(trace.steps.find((s) => s.labelKey === 'trace.investmentPerHectare')?.value).toBe('250,00')
  })

  it('adds the per-linear-metre steps only for an inline plantation', () => {
    const keysOf = (e: ComparisonEntry) => buildCalculationTrace(e, 'pt-BR', 'pt').steps.map((s) => s.labelKey)

    expect(keysOf(entry())).not.toContain('trace.pvsPerLinearM')

    const inlineForm: FormState = { ...form, plantationMethod: 'inline', plantationLineSpacing: '50' }
    const inline = entry({
      form: inlineForm,
      result: { ...computeRawResults(inlineForm, 8, 'pt'), pms: '8' } as unknown as ComparisonEntry['result'],
    })
    expect(keysOf(inline)).toContain('trace.pvsPerLinearM')
    expect(buildCalculationTrace(inline, 'pt-BR', 'pt').inputs.map((i) => i.labelKey)).toContain(
      'calculator.lineSpacingLabel',
    )
  })

  it('renders a dash rather than NaN when a snapshot carries no PMS', () => {
    const trace = buildCalculationTrace(entry({ result: { pms: '' } as ComparisonEntry['result'] }), 'pt-BR', 'pt')
    expect(trace.steps.every((s) => !s.value.includes('NaN'))).toBe(true)
    expect(trace.steps[0].value).toBe('-')
  })
})
