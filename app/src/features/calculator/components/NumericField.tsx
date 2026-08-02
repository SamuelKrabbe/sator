import { Field, Input, InputGroup, Text } from '@chakra-ui/react'
import { useState } from 'react'
import { focusAndScrollIntoView, focusNextField } from '@/utils/dom'
import { sanitizeNumericInputChars } from '@/utils/numbers'
import { useLanguage } from '@/i18n'
import type { FieldValidator } from '@/features/calculator'

interface NumericFieldProps {
    label: string
    placeholder: string
    value: string
    onChange: (value: string) => void
    validate?: FieldValidator
    unit?: string
    unitPosition?: 'prefix' | 'suffix'
    /**
     * 'advance' (default) moves focus to the next field.
     * 'submit' leaves Enter's default behavior alone (submits the enclosing form) — for the last field in a form.
     * 'blur' closes the keyboard instead — for fields with no enclosing form (e.g. the area-specific input).
     */
    onEnter?: 'advance' | 'submit' | 'blur'
    testId?: string
}

export function NumericField({
    label,
    placeholder,
    value,
    onChange,
    validate,
    unit,
    unitPosition = 'suffix',
    onEnter = 'advance',
    testId,
}: NumericFieldProps) {
    const { t } = useLanguage()
    const [touched, setTouched] = useState(false)
    const errorKey = touched ? validate?.(value) ?? null : null

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter' || onEnter === 'submit') return
        e.preventDefault()
        if (onEnter === 'blur') {
            e.currentTarget.blur()
        } else {
            focusNextField(e.currentTarget)
        }
    }

    const unitText = unit ? (
        <Text fontSize="xs" color="muted">{unit}</Text>
    ) : undefined

    return (
        <Field.Root invalid={!!errorKey}>
            <Field.Label fontSize="xs" fontWeight="medium" color="text" mb={1.5}>
                {label}
            </Field.Label>
            <InputGroup
                startElement={unitPosition === 'prefix' ? unitText : undefined}
                endElement={unitPosition === 'suffix' ? unitText : undefined}
            >
                <Input
                    data-testid={testId}
                    inputMode="decimal"
                    enterKeyHint={onEnter === 'advance' ? 'next' : 'done'}
                    placeholder={placeholder}
                    value={value}
                    onKeyDown={handleKeyDown}
                    onFocus={(e) => {
                        e.currentTarget.select()
                        focusAndScrollIntoView(e.currentTarget)
                    }}
                    onBlur={() => setTouched(true)}
                    onChange={e => onChange(sanitizeNumericInputChars(e.target.value))}
                    size="sm"
                    px={2}
                    borderColor={errorKey ? 'danger' : 'border'}
                    color="text"
                    _focus={{
                        borderColor: errorKey ? 'danger' : { _light: "pasture.500", _dark: "pasture.400" },
                        boxShadow: errorKey
                            ? '0 0 0 1px var(--chakra-colors-danger)'
                            : { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                    }}
                />
            </InputGroup>
            {errorKey && (
                <Field.ErrorText fontSize="xs" color="danger">
                    {t(errorKey)}
                </Field.ErrorText>
            )}
        </Field.Root>
    )
}
