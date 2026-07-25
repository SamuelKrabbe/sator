import { Box, Input, Text } from '@chakra-ui/react'
import type { FormState } from '@/features/calculator'
import { sanitizeNumericInputChars } from '@/utils/numbers'
import { focusAndScrollIntoView } from '@/utils/dom'
import { useLanguage } from '@/i18n'

type StringKeyOf<T> = Extract<keyof T, string>;

interface NumericFieldsProps {
    form: FormState;
    onUpdate: (key: StringKeyOf<FormState>, value: string) => void;
}

export function NumericFields({ form, onUpdate }: NumericFieldsProps) {
    const { t, language } = useLanguage();
    const currencySymbol = language === 'pt' ? 'R$' : 'US$';

    const fields: { id: StringKeyOf<FormState>; label: string; last: boolean }[] = [
        { id: 'purityPoint', label: t('calculator.purityLabel'), last: false },
        { id: 'viability', label: t('calculator.viabilityLabel'), last: false },
        { id: 'germination', label: t('calculator.germinationLabel'), last: false },
        { id: 'weightPerHectare', label: t('calculator.weightPerHectareLabel'), last: false },
        { id: 'pricePerKg', label: t('calculator.pricePerKgLabel', { currencySymbol }), last: true },
    ];

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, isLast: boolean) => {
        if (e.key === 'Enter') {
            if (!isLast) {
                e.preventDefault();
                
                // Find and focus the next input or select element in the form
                const formElement = e.currentTarget.form;
                if (formElement) {
                    const focusableElements = Array.from(
                        formElement.querySelectorAll(
                          `input:not([disabled]), 
                          select:not([disabled]), 
                          button[type="submit"]`
                        )
                    ) as HTMLElement[];
                    
                    const currentIndex = focusableElements.indexOf(e.currentTarget);
                    if (currentIndex > -1 && focusableElements[currentIndex + 1]) {
                        focusAndScrollIntoView(focusableElements[currentIndex + 1]);
                    }
                }
            }
            // If isLast is true, allow the default Enter behavior to submit the form
        }
    };

    return (
        <>
            {fields.map(f => (
                <Box key={f.id}>
                    <Text fontSize="xs" fontWeight="medium" color="text" mb={1.5}>
                        {f.label}
                    </Text>
                    <Input
                        inputMode="decimal"
                        placeholder={t('calculator.valuePlaceholder')}
                        enterKeyHint={f.last ? "done" : "next"}
                        value={form[f.id] ?? ''}
                        onKeyDown={e => handleKeyDown(e, f.last)}
                        onFocus={(e) => focusAndScrollIntoView(e.currentTarget)}
                        onChange={e => {
                            onUpdate(f.id, sanitizeNumericInputChars(e.target.value));
                        }}
                        size="sm"
                        px={2}
                        borderColor="border"
                        color="text"
                        _focus={{
                            borderColor: { _light: "pasture.500", _dark: "pasture.400" },
                            boxShadow: { _light: "0 0 0 1px var(--chakra-colors-pasture-500)", _dark: "0 0 0 1px var(--chakra-colors-pasture-400)" },
                        }}
                    />
                </Box>
            ))}
        </>
    );
}
