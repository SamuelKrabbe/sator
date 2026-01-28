import { Box, Button, Input, Stack, Card, Text, Heading } from '@chakra-ui/react';
import { FormSelect } from '@/components/FormSelect';
import { cultivarOptions } from '@/data/cultivars';
import { useSPVCalculator } from '@/hooks/useSPVCalculator';
import type { FormState, Result } from '@/types/index';

export default function SPVCalculator() {
    const { form, result, handleChange, calculate, isInline } = useSPVCalculator();

    return (
        <Box maxW="md" mx="auto" p={4}>
            <Card.Root variant="outline">
                <Card.Body>
                    <Heading size="md" mb={4}>Calculadora de Semeadura</Heading>
                    <Stack gap={4}>
                        <FormSelect
                            label="Cultivar"
                            value={form.cultivarName}
                            options={cultivarOptions}
                            onChange={(v) => handleChange('cultivarName', v)}
                        />

                        <FormSelect
                            label="Padrão (Semente)"
                            value={form.cultivarLine}
                            options={[{ label: 'Podium', value: 'podium' }, { label: 'Golden', value: 'golden' }]}
                            onChange={(v) => handleChange('cultivarLine', v)}
                        />

                        <FormSelect
                            label="Método de Plantio"
                            value={form.plantationMethod}
                            options={[{ label: 'À lanço', value: 'throw' }, { label: 'Em linha', value: 'inline' }]}
                            onChange={(v) => handleChange('plantationMethod', v)}
                        />

                        {isInline && (
                            <Input
                                placeholder="Espaçamento entre linhas (cm)"
                                value={form.plantationLineSpacing}
                                onChange={e => handleChange('plantationLineSpacing', e.target.value)}
                            />
                        )}

                        <NumericFields form={form} onUpdate={handleChange} />

                        <Button colorPalette="green" variant="surface" size="lg" onClick={calculate} width="full">
                            Calcular Resultados
                        </Button>
                    </Stack>
                </Card.Body>
            </Card.Root>

            {result && <ResultDisplay result={result} method={form.plantationMethod} />}
        </Box>
    );
}

type StringKeyOf<T> = Extract<keyof T, string>;

interface NumericFieldsProps {
    form: FormState;
    onUpdate: (key: StringKeyOf<FormState>, value: string) => void;
}

function NumericFields({ form, onUpdate }: NumericFieldsProps) {
    const fields: { id: StringKeyOf<FormState>; label: string }[] = [
        { id: 'purityPoint', label: 'Ponto de pureza (%)' },
        { id: 'viability', label: 'Viabilidade (%)' },
        { id: 'germination', label: 'Pegamento (Germinação %)' },
        { id: 'weightPerHectare', label: 'Kg por hectare' },
        { id: 'pricePerKg', label: 'Preço por Kg (R$)' },
    ];

    return (
        <>
            {fields.map(f => (
                <Input
                    key={f.id}
                    placeholder={f.label}
                    value={form[f.id]}
                    onChange={e => onUpdate(f.id, e.target.value)}
                />
            ))}
        </>
    );
}

interface ResultDisplayProps {
    result: Result;
    method: FormState['plantationMethod'];
}

function ResultDisplay({ result, method }: ResultDisplayProps) {
    const isThrow = method === 'throw';
    const unit = isThrow ? 'm²' : 'm linear';

    return (
        <Card.Root mt={6} bg="green.50" borderColor="green.200">
            <Card.Body>
                <Stack gap={3}>
                    <ResultRow
                        label={`Sementes Puras Viáveis / ${unit}`}
                        value={
                            isThrow
                                ? result.pureAndViableSeedsPerM2
                                : result.pureAndViableSeedsPerLinearM
                        }
                    />
                    <ResultRow
                        label={`Plantas Estabelecidas / ${unit}`}
                        value={
                            isThrow
                                ? result.establishedPlantsPerM2
                                : result.establishedPlantsPerLinearM
                        }
                    />
                    <ResultRow
                        label="Investimento Total / ha"
                        value={`R$ ${result.investmentPerHectare.toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                        })}`}
                        isTotal
                    />
                </Stack>
            </Card.Body>
        </Card.Root>
    );
}

interface ResultRowProps {
    label: string;
    value: string | number;
    isTotal?: boolean;
}

function ResultRow({ label, value, isTotal = false }: ResultRowProps) {
    return (
        <Stack
            direction="row"
            justify="space-between"
            alignItems="center"
            borderColor="green.200"
            pb={2}
        >
            <Text fontSize="sm" color="gray.600">{label} </Text>
            <Text
                fontWeight="bold"
                color={isTotal ? 'green.700' : 'black'}
                fontSize={isTotal ? 'lg' : 'md'}
            >
                {value}
            </Text>
        </Stack>
    );
}
