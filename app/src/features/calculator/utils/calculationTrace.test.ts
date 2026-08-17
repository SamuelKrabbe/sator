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
}

const entry = (overrides: Partial<ComparisonEntry> = {}): ComparisonEntry => ({
  id: 'entry-1',
  addedAt: 0,
  cultivarName: 'Marandu',
  standardName: 'Padrão',
  form,
  result: { ...computeRawResults(form, 8), pms: '8' } as unknown as ComparisonEntry['result'],
  ...overrides,
})

describe('buildCalculationTrace', () => {
  it('restates every input the derivation consumes', () => {
    const trace = buildCalculationTrace(entry(), 'pt-BR')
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
    const raw = computeRawResults(form, 8)
    const trace = buildCalculationTrace(entry(), 'pt-BR')

    const plantsPerM2 = trace.steps.find((s) => s.labelKey === 'trace.plantsPerM2')
    expect(plantsPerM2?.value).toBe(raw.establishedPlantsPerM2.toLocaleString('pt-BR', { maximumFractionDigits: 1 }))

    const investment = trace.steps.find((s) => s.labelKey === 'trace.investmentPerHectare')
    expect(investment?.value).toBe(raw.investmentPerHectare.toLocaleString('pt-BR', { maximumFractionDigits: 2 }))
  })

  it('adds the per-linear-metre steps only for an inline plantation', () => {
    const keysOf = (e: ComparisonEntry) => buildCalculationTrace(e, 'pt-BR').steps.map((s) => s.labelKey)

    expect(keysOf(entry())).not.toContain('trace.pvsPerLinearM')

    const inlineForm: FormState = { ...form, plantationMethod: 'inline', plantationLineSpacing: '50' }
    const inline = entry({
      form: inlineForm,
      result: { ...computeRawResults(inlineForm, 8), pms: '8' } as unknown as ComparisonEntry['result'],
    })
    expect(keysOf(inline)).toContain('trace.pvsPerLinearM')
    expect(buildCalculationTrace(inline, 'pt-BR').inputs.map((i) => i.labelKey)).toContain(
      'calculator.lineSpacingLabel',
    )
  })

  it('renders a dash rather than NaN when a snapshot carries no PMS', () => {
    const trace = buildCalculationTrace(entry({ result: { pms: '' } as ComparisonEntry['result'] }), 'pt-BR')
    expect(trace.steps.every((s) => !s.value.includes('NaN'))).toBe(true)
    expect(trace.steps[0].value).toBe('-')
  })
})
