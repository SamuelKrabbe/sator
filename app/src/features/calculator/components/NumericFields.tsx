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
    /** The selected cultivar's cached details, for the published planting target. */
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

// Applied only on a tap: a seller who typed a target must never find it silently replaced.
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
            // The same number the result shows as established plants, so it carries the same name.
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
            {/* M3 segmented button: two peers that change which field follows. Full width at every
                size: hugging its labels, it sat ragged against the fields' edge on desktop. */}
            <SegmentGroup.Root
                aria-label={t('calculator.quantityModeLabel')}
                value={form.quantityMode}
                onValueChange={(e) => {
                    if (e.value === 'target') markUsed();
                    onUpdate('quantityMode', e.value ?? 'weight');
                }}
                size="md"
                width="full"
                // The recipe's max-content floor widened the whole page at 200% text.
                minW={0}
                boxSizing="border-box"
                // Narrower sides than the recipe's: a "Novo" pill beside the label would wrap in a 360px half.
                css={{
                    // 48px touch floor; the recipe's md item is 40px. Height grows so a label wraps
                    // at large text sizes instead of running off the screen.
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
