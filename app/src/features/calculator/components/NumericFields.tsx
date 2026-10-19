import { SegmentGroup } from '@chakra-ui/react'
import type { FieldValidator, FormState } from '@/features/calculator'
import { NumericField, validatePercentRange, validatePositive } from '@/features/calculator'
import { useLanguage } from '@/i18n'
import { NewBadge, useNewBadge } from '@/features/whatsNew'

type StringKeyOf<T> = Extract<keyof T, string>;

interface NumericFieldsProps {
    form: FormState;
    onUpdate: (key: StringKeyOf<FormState>, value: string) => void;
    showErrors: boolean;
}

interface FieldSpec {
    id: StringKeyOf<FormState>;
    label: string;
    unit: string;
    validate: FieldValidator;
    last: boolean;
    helperText?: string;
}

export function NumericFields({ form, onUpdate, showErrors }: NumericFieldsProps) {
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
            {/* M3 segmented button: two peers that change which field follows, full width on a phone. */}
            <SegmentGroup.Root
                aria-label={t('calculator.quantityModeLabel')}
                value={form.quantityMode}
                onValueChange={(e) => {
                    if (e.value === 'target') markUsed();
                    onUpdate('quantityMode', e.value ?? 'weight');
                }}
                size="md"
                width={{ base: "full", sm: "fit-content" }}
                boxSizing="border-box"
                // Narrower sides than the recipe's: a "Novo" pill beside the label would wrap in a 360px half.
                css={{
                    // 48px touch floor; the recipe's md item is 40px and minHeight beats its height.
                    '& [data-part="item"]': { flex: 1, justifyContent: 'center', paddingInline: 'var(--chakra-spacing-1)', minHeight: 'var(--chakra-sizes-12)' },
                    '& [data-part="item-text"]': { whiteSpace: 'nowrap' },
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
            {fields.slice(3).map(renderField)}
        </>
    );
}
