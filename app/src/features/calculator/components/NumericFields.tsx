import { Box, Button, Field, Flex, SegmentGroup, SimpleGrid, Stack, Text } from '@chakra-ui/react'
import { MdCheck } from 'react-icons/md'
import type { FieldValidator, FormState } from '@/features/calculator'
import { NumericField, formatInputNumber, targetSuggestions, validatePercentRange, validatePositive } from '@/features/calculator'
import type { CultivarDetailsResponse } from '@/features/cultivars'
import { formatRange } from '@/features/cultivars/components/formatRange'
import { sourceName } from '@/features/cultivars/components/detailsDisplay'
import { parseNumber } from '@/utils/numbers'
import { toLocaleFormat } from '@/utils/formatting'
import { useLanguage } from '@/i18n'
import { NewBadge, useNewBadge } from '@/features/whatsNew'

type StringKeyOf<T> = Extract<keyof T, string>;

interface FormFieldsProps {
    form: FormState;
    onUpdate: (key: StringKeyOf<FormState>, value: string) => void;
    showErrors: boolean;
}

interface QuantityFieldsProps extends FormFieldsProps {
    /** Detalhes em cache da cultivar selecionada, para a meta de plantio publicada. */
    details?: CultivarDetailsResponse | null;
    /** No desktop o modo divide a linha com o método, então leva um rótulo como os vizinhos. */
    modeLabelled?: boolean;
}

interface FieldSpec {
    id: StringKeyOf<FormState>;
    label: string;
    unit: string;
    validate: FieldValidator;
    last?: boolean;
    helperText?: string;
}

// Aplicado só num toque: um vendedor que digitou uma meta nunca pode vê-la trocada em silêncio.
function TargetSuggestion({ form, details, onApply }: {
    form: FormState;
    details: CultivarDetailsResponse;
    onApply: (value: string) => void;
}) {
    const { t, language, locale } = useLanguage();
    const range = formatRange(details.target_plants_m2, t('cultivars.unitPlants'), locale, t);
    if (!range) return null;
    const values = targetSuggestions(details.target_plants_m2, form, language);
    const current = parseNumber(form.plantTarget, language);
    return (
        <Stack gap={2}>
            <Text textStyle="bodySm" color="muted">
                {t('calculator.sourceRecommends', { source: sourceName(details, t), range })}
            </Text>
            {values.length > 0 && (
                <Flex wrap="wrap" gap={2}>
                    {values.map((value) => {
                        const selected = current === value;
                        return (
                            <Button
                                key={value}
                                type="button"
                                size="sm"
                                minH={12}
                                borderRadius="control"
                                variant="outline"
                                borderColor={selected ? 'secondaryContainer' : 'outline'}
                                bg={selected ? 'secondaryContainer' : 'transparent'}
                                color={selected ? 'onSecondaryContainer' : 'text'}
                                textStyle="label"
                                aria-pressed={selected}
                                onClick={() => onApply(formatInputNumber(value, language))}
                            >
                                {selected && <MdCheck aria-hidden="true" />}
                                {t('calculator.applyTarget', { value: toLocaleFormat(value, locale, 0, 1) })}
                            </Button>
                        );
                    })}
                </Flex>
            )}
        </Stack>
    );
}

function FormField({ field, form, onUpdate, showErrors }: FormFieldsProps & { field: FieldSpec }) {
    const { t } = useLanguage();
    return (
        <NumericField
            label={field.label}
            placeholder={t('calculator.valuePlaceholder')}
            value={form[field.id] ?? ''}
            onChange={(value) => onUpdate(field.id, value)}
            validate={field.validate}
            unit={field.unit || undefined}
            unitPosition={field.id === 'pricePerKg' ? 'prefix' : 'suffix'}
            onEnter={field.last ? 'submit' : 'advance'}
            showError={showErrors}
            helperText={field.helperText}
        />
    );
}

/** O que o laudo do lote informa: três porcentagens, lado a lado onde há largura. */
export function LotFields(props: FormFieldsProps) {
    const { t } = useLanguage();
    const fields: FieldSpec[] = [
        { id: 'purityPoint', label: t('calculator.purityLabel'), unit: '%', validate: validatePercentRange },
        { id: 'viability', label: t('calculator.viabilityLabel'), unit: '%', validate: validatePercentRange },
        { id: 'germination', label: t('calculator.germinationLabel'), unit: '%', validate: validatePercentRange },
    ];
    return (
        <SimpleGrid
            columns={{ base: 1, lg: 3 }}
            columnGap={3}
            rowGap={{ base: 3, lg: 0 }}
            // Um rótulo que quebra em duas linhas empurraria só o próprio campo; o subgrid
            // divide as linhas de rótulo, campo e erro entre os três.
            css={{
                '@media (min-width: 1024px)': {
                    '& > [data-part="root"]': { display: 'grid', gridTemplateRows: 'subgrid', gridRow: 'span 3', alignItems: 'end' },
                    '& [data-part="error-text"]': { alignSelf: 'start' },
                },
            }}
        >
            {fields.map((field) => <FormField key={field.id} field={field} {...props} />)}
        </SimpleGrid>
    );
}

export function QuantityFields({ details, modeLabelled = false, ...props }: QuantityFieldsProps) {
    const { form, onUpdate } = props;
    const { t, language } = useLanguage();
    const { markUsed } = useNewBadge('plantTarget');
    const currencySymbol = language === 'pt' ? 'R$' : 'US$';
    const isTarget = form.quantityMode === 'target';
    const unit = form.plantationMethod === 'inline' ? t('calculator.unitLinearM') : t('calculator.unitM2');

    const quantityField: FieldSpec = isTarget
        ? {
            id: 'plantTarget',
            // O mesmo número que o resultado mostra como plantas estabelecidas, com o mesmo nome.
            label: t('calculator.establishedPlantsPerUnit', { unit }),
            unit: '',
            validate: validatePositive,
            helperText: t('calculator.targetHelper'),
        }
        : { id: 'weightPerHectare', label: t('calculator.weightPerHectareLabel'), unit: 'kg', validate: validatePositive };
    const priceField: FieldSpec = {
        id: 'pricePerKg',
        label: t('calculator.pricePerKgLabel', { currencySymbol }),
        unit: currencySymbol,
        validate: validatePositive,
        last: true,
    };

    return (
        <>
            {/* Botão segmentado M3: dois pares que mudam qual campo vem depois. Largura total sempre:
                abraçando os rótulos, ficava torto contra a borda dos campos no desktop. */}
            {/* Field.Root dá entre rótulo e controle o mesmo respiro dos campos ao lado. */}
            <Field.Root gridColumn={{ lg: form.plantationMethod === 'inline' ? 'span 6' : 'span 4' }} minW={0}>
                {modeLabelled && (
                    <Text aria-hidden="true" textStyle="label" color="muted" mb={2}>{t('calculator.quantityModeLabel')}</Text>
                )}
                <SegmentGroup.Root
                    aria-label={t('calculator.quantityModeLabel')}
                    value={form.quantityMode}
                    onValueChange={(e) => {
                        if (e.value === 'target') markUsed();
                        onUpdate('quantityMode', e.value ?? 'weight');
                    }}
                    size="md"
                    width="full"
                    // O piso max-content do recipe alargava a página inteira com texto a 200%.
                    minW={0}
                    boxSizing="border-box"
                    // Laterais mais estreitas que as do recipe: um selo "Novo" quebraria numa metade de 360px.
                    css={{
                        // Piso de toque de 48px; o item md do recipe tem 40px. A altura cresce para o rótulo
                        // quebrar com texto grande em vez de sair da tela.
                        '& [data-part="item"]': { flex: 1, minWidth: 0, justifyContent: 'center', paddingInline: 'var(--chakra-spacing-1)', minHeight: 'var(--chakra-sizes-12)', height: 'auto' },
                        '& [data-part="item-text"]': { textAlign: 'center' },
                    }}
                >
                    <SegmentGroup.Indicator bg="secondaryContainer" boxShadow="none" />
                    <SegmentGroup.Items
                        items={[
                            { value: 'weight', label: t('calculator.modeWeight') },
                            {
                                value: 'target',
                                label: (
                                    <>
                                        {t('calculator.modeTarget')}{' '}
                                        <NewBadge featureId="plantTarget" variant="pill" />
                                    </>
                                ),
                            },
                        ]}
                    />
                </SegmentGroup.Root>
            </Field.Root>
            <SimpleGrid gridColumn={{ lg: '1 / -1' }} columns={{ base: 1, lg: 2 }} gap={3} alignItems="start">
                <Stack gap={3} minW={0}>
                    <FormField key={quantityField.id} field={quantityField} {...props} />
                    {isTarget && details && (
                        <TargetSuggestion form={form} details={details} onApply={(value) => onUpdate('plantTarget', value)} />
                    )}
                </Stack>
                <Box minW={0}>
                    <FormField field={priceField} {...props} />
                </Box>
            </SimpleGrid>
        </>
    );
}
