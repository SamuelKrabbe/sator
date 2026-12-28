import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { emptyForm } from '../utils/formState'
import { QuantityFields } from './NumericFields'

beforeEach(() => localStorage.clear())

function renderFields(onUpdate = vi.fn()) {
  render(<QuantityFields form={emptyForm} onUpdate={onUpdate} showErrors={false} />)
  return onUpdate
}

describe('QuantityFields new-feature mark', () => {
  it('puts a "Novo" pill inside the Meta de plantas segment only, for a seller who has not used it', () => {
    renderFields()

    expect(screen.getByRole('radio', { name: 'Meta de plantas Novo' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Quantidade (kg/ha)' })).toBeInTheDocument()
  })

  it('takes the mark away for good once the target mode is chosen', async () => {
    const onUpdate = renderFields()
    await userEvent.click(screen.getByRole('radio', { name: 'Meta de plantas Novo' }))

    expect(onUpdate).toHaveBeenCalledWith('quantityMode', 'target')
    expect(screen.queryByText('Novo')).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('newFeatures') ?? '{}').plantTarget.used).toBe(true)
  })

  it('keeps the mark when the other segment is chosen', async () => {
    renderFields()
    await userEvent.click(screen.getByRole('radio', { name: 'Quantidade (kg/ha)' }))

    expect(screen.getByText('Novo')).toBeInTheDocument()
  })
})

describe('QuantityFields published target', () => {
  const details = {
    id: 'd',
    cultivar_id: 'c',
    sources: [{ type: 'embrapa' as const, title: null, url: null, checked_on: null }],
    target_plants_m2: { lower: '10', upper: '15' },
  }
  const targetForm = { ...emptyForm, plantationMethod: 'throw' as const, quantityMode: 'target' as const }

  it('fills the target only when a suggestion is tapped', async () => {
    const onUpdate = vi.fn()
    render(<QuantityFields form={targetForm} onUpdate={onUpdate} showErrors={false} details={details} />)

    expect(screen.getByText('Embrapa recomenda 10 a 15 plantas/m²')).toBeInTheDocument()
    expect(onUpdate).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Usar 15' }))
    expect(onUpdate).toHaveBeenCalledWith('plantTarget', '15')
  })

  it('offers per-linear-metre values for a row sowing', async () => {
    const onUpdate = vi.fn()
    const inline = { ...targetForm, plantationMethod: 'inline' as const, plantationLineSpacing: '45' }
    render(<QuantityFields form={inline} onUpdate={onUpdate} showErrors={false} details={details} />)

    await userEvent.click(screen.getByRole('button', { name: 'Usar 4,5' }))
    expect(onUpdate).toHaveBeenCalledWith('plantTarget', '4,5')
  })

  it('marks the suggestion already in the field', () => {
    render(<QuantityFields form={{ ...targetForm, plantTarget: '10' }} onUpdate={vi.fn()} showErrors={false} details={details} />)

    expect(screen.getByRole('button', { name: 'Usar 10' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Usar 15' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows nothing in weight mode', () => {
    render(<QuantityFields form={{ ...targetForm, quantityMode: 'weight' }} onUpdate={vi.fn()} showErrors={false} details={details} />)

    expect(screen.queryByText(/Embrapa recomenda/)).not.toBeInTheDocument()
  })
})
