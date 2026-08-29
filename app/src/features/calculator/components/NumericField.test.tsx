import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChakraProvider } from '@chakra-ui/react'
import { NumericField } from './NumericField'
import { system } from '@/theme'

describe('NumericField', () => {
  it('selects the whole current value when focused, so typing replaces it', async () => {
    const user = userEvent.setup()
    render(
      <ChakraProvider value={system}>
        <NumericField
          testId="qty"
          label="Quantidade"
          placeholder="Digite o valor"
          value="123"
          onChange={() => {}}
        />
      </ChakraProvider>,
    )

    const input = screen.getByTestId('qty') as HTMLInputElement
    await user.click(input)

    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(3)
  })
})
