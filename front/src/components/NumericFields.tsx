import { Box, Input, Text } from '@chakra-ui/react'
import type { FormState } from '@/types/index'

type StringKeyOf<T> = Extract<keyof T, string>;

interface NumericFieldsProps {
    form: FormState;
    onUpdate: (key: StringKeyOf<FormState>, value: string) => void;
}

export default function NumericFields({ form, onUpdate }: NumericFieldsProps) {
    const fields: { id: StringKeyOf<FormState>; label: string }[] = [
        { id: 'purityPoint', label: 'Ponto de pureza (%)' },
        { id: 'viability', label: 'Viabilidade (%)' },
        { id: 'germination', label: 'Pegamento de Planta (%)' },
        { id: 'weightPerHectare', label: 'Kg por hectare' },
        { id: 'pricePerKg', label: 'Preço por Kg (R$)' },
    ];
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
                        value={form[f.id] ?? ''}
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
