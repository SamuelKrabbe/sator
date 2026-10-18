import type { FieldValidator, FormState } from '@/features/calculator'
import { NumericField, validatePercentRange, validatePositive } from '@/features/calculator'
import { useLanguage } from '@/i18n'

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
}

export function NumericFields({ form, onUpdate, showErrors }: NumericFieldsProps) {
    const { t, language } = useLanguage();
    const currencySymbol = language === 'pt' ? 'R$' : 'US$';

    const fields: FieldSpec[] = [
        { id: 'purityPoint', label: t('calculator.purityLabel'), unit: '%', validate: validatePercentRange, last: false },
        { id: 'viability', label: t('calculator.viabilityLabel'), unit: '%', validate: validatePercentRange, last: false },
        { id: 'germination', label: t('calculator.germinationLabel'), unit: '%', validate: validatePercentRange, last: false },
        { id: 'weightPerHectare', label: t('calculator.weightPerHectareLabel'), unit: 'kg', validate: validatePositive, last: false },
        { id: 'pricePerKg', label: t('calculator.pricePerKgLabel', { currencySymbol }), unit: currencySymbol, validate: validatePositive, last: true },
    ];

    return (
        <>
            {fields.map(f => (
                <NumericField
                    key={f.id}
                    label={f.label}
                    placeholder={t('calculator.valuePlaceholder')}
                    value={form[f.id] ?? ''}
                    onChange={(value) => onUpdate(f.id, value)}
                    validate={f.validate}
                    unit={f.unit}
                    unitPosition={f.id === 'pricePerKg' ? 'prefix' : 'suffix'}
                    onEnter={f.last ? 'submit' : 'advance'}
                    showError={showErrors}
                />
            ))}
        </>
    );
}
