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
