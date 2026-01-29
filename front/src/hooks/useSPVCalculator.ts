import { useState } from 'react';
import type { FormState, Result } from '@/types/index';
import { cultivars } from '@/data/cultivars';
import { calculateResults, toInternationalFormat } from '@/utils';
import { sanitizePtBrNumberInput, toPtBrFormat } from '@/utils';

export function useSPVCalculator() {
  const [form, setForm] = useState<FormState>({
    cultivarName: '',
    cultivarLine: '',
    plantationMethod: '',
    plantationLineSpacing: '',
    purityPoint: '',
    viability: '',
    germination: '',
    weightPerHectare: '',
    pricePerKg: '',
  });

  const [result, setResult] = useState<Result | null>(null);

  const calculate = () => {
    const selectedCultivar = cultivars.find(c => c.name.toString() === form.cultivarName);
    if (!selectedCultivar || !form.cultivarLine) return;

    const sanitizedValues = {
      ...form,
      purityPoint: toInternationalFormat(form.purityPoint),
      viability: toInternationalFormat(form.viability),
      germination: toInternationalFormat(form.germination),
      weightPerHectare: toInternationalFormat(form.weightPerHectare),
      pricePerKg: toInternationalFormat(form.pricePerKg),
      plantationLineSpacing: toInternationalFormat(form.plantationLineSpacing),
    };

    const newResult = calculateResults(sanitizedValues, selectedCultivar);
    setResult(newResult);
    return newResult;
  };

  const handleChange = (key: keyof FormState, value: string) => {
    const sanitized = ['cultivarName', 'cultivarLine', 'plantationMethod'].includes(key)
      ? value
      : sanitizePtBrNumberInput(toPtBrFormat(value));
    setForm(prev => ({ ...prev, [key]: sanitized }));
  };

  return {
    form,
    result,
    handleChange,
    calculate,
    isInline: form.plantationMethod === 'inline'
  };
}
