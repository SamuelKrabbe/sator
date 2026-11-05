import { Button, Flex, SegmentGroup, Stack, Text } from '@chakra-ui/react'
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

interface NumericFieldsProps {
    form: FormState;
    onUpdate: (key: StringKeyOf<FormState>, value: string) => void;
    showErrors: boolean;
    /** Detalhes em cache da cultivar selecionada, para a meta de plantio publicada. */
    details?: CultivarDetailsResponse | null;
}

interface FieldSpec {
    id: StringKeyOf<FormState>;
    label: string;
    unit: string;
    validate: FieldValidator;
    last: boolean;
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

export function NumericFields({ form, onUpdate, showErrors, details }: NumericFieldsProps) {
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
            last: false,
            helperText: t('calculator.targetHelper'),
        }
        : { id: 'weightPerHectare', label: t('calculator.weightPerHectareLabel'), unit: 'kg', validate: validatePositive, last: false };

    const fields: FieldSpec[] = [
        { id: 'purityPoint', label: t('calculator.purityLabel'), unit: '%', validate: validatePercentRange, last: false },
        { id: 'viability', label: t('calculator.viabilityLabel'), unit: '%', validate: validatePercentRange, last: false },
        { id: 'germination', label: t('calculator.germinationLabel'), unit: '%', validate: validatePercentRange, last: false },
        quantityField,
        { id: 'pricePerKg', label: t('calculator.pricePerKgLabel', { currencySymbol }), unit: currencySymbol, validate: validatePositive, last: true },
    ];

    const renderField = (f: FieldSpec) => (
        <NumericField
            key={f.id}
            label={f.label}
            placeholder={t('calculator.valuePlaceholder')}
            value={form[f.id] ?? ''}
            onChange={(value) => onUpdate(f.id, value)}
            validate={f.validate}
            unit={f.unit || undefined}
            unitPosition={f.id === 'pricePerKg' ? 'prefix' : 'suffix'}
            onEnter={f.last ? 'submit' : 'advance'}
            showError={showErrors}
            helperText={f.helperText}
        />
    );

    return (
        <>
            {fields.slice(0, 3).map(renderField)}
            {/* Botão segmentado M3: dois pares que mudam qual campo vem depois. Largura total sempre:
                abraçando os rótulos, ficava torto contra a borda dos campos no desktop. */}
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
            {renderField(fields[3])}
            {isTarget && details && (
                <TargetSuggestion form={form} details={details} onApply={(value) => onUpdate('plantTarget', value)} />
            )}
            {fields.slice(4).map(renderField)}
        </>
    );
}
