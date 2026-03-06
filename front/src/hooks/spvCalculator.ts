import { useState } from 'react';
import type { CultivarResponse, FormState, Result } from '@/types/index';
import { useCultivars } from '@/contexts/cultivars';
import { calculateResults, toInternationalFormat } from '@/utils';

export function useSPVCalculator() {
  const { cultivars } = useCultivars();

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
    const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name.toString() === form.cultivarName);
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

  return {
    form,
    result,
    setForm,
    setResult,
    calculate,
    isInline: form.plantationMethod === 'inline'
  };
}
