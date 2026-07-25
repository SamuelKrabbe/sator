import { useState } from 'react';
import { 
  type FormState, 
  type Result,
  calculateResults
} from '@/features/calculator';
import { 
  type CultivarResponse,
  useCultivars
} from '@/features/cultivars';

export function useSPVCalculator() {
  const { cultivars } = useCultivars();
  const [form, setForm] = useState<FormState>({
    cultivarName: '',
    cultivarStandard: '',
    customPMS: null,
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
    if (!selectedCultivar || !form.cultivarStandard) return;

    const newResult = calculateResults(form, selectedCultivar);
    setResult(newResult);
    return newResult;
  };

  return {
    form,
    result,
    setForm,
    setResult,
    calculate,
    isInline: form.plantationMethod === 'inline',
  };
}
