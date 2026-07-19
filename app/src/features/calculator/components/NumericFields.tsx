import { Box, Input, Text } from '@chakra-ui/react'
import type { FormState } from '@/features/calculator'

type StringKeyOf<T> = Extract<keyof T, string>;

interface NumericFieldsProps {
    form: FormState;
    onUpdate: (key: StringKeyOf<FormState>, value: string) => void;
}

export function NumericFields({ form, onUpdate }: NumericFieldsProps) {
    const fields: { id: StringKeyOf<FormState>; label: string; last: boolean }[] = [
        { id: 'purityPoint', label: 'Ponto de pureza (%)', last: false },
        { id: 'viability', label: 'Viabilidade (%)', last: false },
        { id: 'germination', label: 'Pegamento de Planta (%)', last: false },
        { id: 'weightPerHectare', label: 'Kg por hectare', last: false },
        { id: 'pricePerKg', label: 'Preço por Kg (R$)', last: true },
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
                        focusableElements[currentIndex + 1].focus();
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
                    <Text fontSize="xs" fontWeight="medium" color="gray.700" mb={1.5}>
                        {f.label}
                    </Text>
                    <Input
                        inputMode="decimal"
                        placeholder="Digite o valor"
                        enterKeyHint={f.last ? "done" : "next"}
                        value={form[f.id] ?? ''}
                        onKeyDown={e => handleKeyDown(e, f.last)}
                        onChange={e => {
                            const value = e.target.value;
                            if (value === '' || /^\d*[,.]?\d*$/.test(value)) {
                                onUpdate(f.id, value);
                            }
                        }}
                        size="sm"
                        px={2}
                        borderColor="pasture.200"
                        color="text"
                        _focus={{ borderColor: "pasture.500", boxShadow: "0 0 0 1px var(--chakra-colors-pasture-500)" }}
                    />
                </Box>
            ))}
        </>
    );
}
