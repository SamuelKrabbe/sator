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
    // advance moves focus, submit leaves Enter alone for a form's last field, and blur
    // closes the keyboard where there is no enclosing form.
    onEnter?: 'advance' | 'submit' | 'blur'
    testId?: string
    // Submit marks every field at once, including ones the user never visited.
    showError?: boolean
    // Supporting text under the field; an error takes its place, as in M3.
    helperText?: string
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
    showError = false,
    helperText,
}: NumericFieldProps) {
    const { t, language } = useLanguage()
    const [touched, setTouched] = useState(false)
    const errorKey = touched || showError ? validate?.(value, language) ?? null : null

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
        <Text textStyle="bodySm" color="muted">{unit}</Text>
    ) : undefined

    return (
        <Field.Root invalid={!!errorKey}>
            <Field.Label textStyle="label" color="muted" mb={2}>
                {label}
            </Field.Label>
            <InputGroup
                startElement={unitPosition === 'prefix' ? unitText : undefined}
                endElement={unitPosition === 'suffix' ? unitText : undefined}
            >
                {/* h={12} = 48px, app/'s touch density floor (spec 3.5); the global
                    :focus-visible ring replaces the old hand-rolled _focus block. */}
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
                    h={12}
                    px={2}
                    textStyle="body"
                    borderRadius="control"
                    borderColor={errorKey ? 'danger' : 'border'}
                    color="text"
                />
            </InputGroup>
            {errorKey ? (
                <Field.ErrorText textStyle="bodySm" color="danger">
                    {t(errorKey)}
                </Field.ErrorText>
            ) : helperText && (
                <Field.HelperText textStyle="bodySm" color="muted">
                    {helperText}
                </Field.HelperText>
            )}
        </Field.Root>
    )
}
