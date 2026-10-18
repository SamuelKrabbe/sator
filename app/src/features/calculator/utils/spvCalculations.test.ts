import { describe, it, expect } from 'vitest';
import { calculateResults, computeRawResults, getPMS, isCustomStandard, isFormValid, resolveQuantity } from './spvCalculations';
import type { StandardWithPms } from '@/features/standards';
import type { FormState } from '@/features/calculator';

const cultivarId = 'cultivar-1';
const otherCultivarId = 'cultivar-2';
const standards: StandardWithPms[] = [
  { id: 'std-1', name: 'Revestida', pms: { [cultivarId]: 12.5 } },
  { id: 'std-2', name: 'Grafitada', pms: {} },
];
const cultivar = { id: cultivarId } as never;
const otherCultivar = { id: otherCultivarId } as never;

describe('getPMS', () => {
  it('reads the recorded value for the selected standard', () => {
    const form = { cultivarStandard: 'std-1', customPMS: '' } as never;
    expect(getPMS(cultivar, form, standards, 'pt')).toBe(12.5);
  });

  it('falls back to the typed value when the standard has no record', () => {
    const form = { cultivarStandard: 'std-2', customPMS: '9,5' } as never;
    expect(getPMS(cultivar, form, standards, 'pt')).toBe(9.5);
  });

  it('still supports the explicit other option', () => {
    const form = { cultivarStandard: 'other', customPMS: '7' } as never;
    expect(getPMS(cultivar, form, standards, 'pt')).toBe(7);
  });

  // Three decimals are normal for PMS: an English user's "1.125" is 1.125 g, not 1125.
  it('reads a typed PMS under the active language', () => {
    const form = { cultivarStandard: 'other', customPMS: '1.125' } as never;
    expect(getPMS(cultivar, form, standards, 'en')).toBe(1.125);
    expect(getPMS(cultivar, form, standards, 'pt')).toBe(1125);
  });

  it('returns 0 when nothing is selected', () => {
    const form = { cultivarStandard: '', customPMS: '' } as never;
    expect(getPMS(cultivar, form, standards, 'pt')).toBe(0);
  });
});

describe('isCustomStandard', () => {
  it('is false for a standard with a recorded PMS for the selected cultivar', () => {
    expect(isCustomStandard({ cultivarStandard: 'std-1' }, cultivar, standards)).toBe(false);
  });

  it('is true for a standard with no recorded PMS for the selected cultivar', () => {
    expect(isCustomStandard({ cultivarStandard: 'std-1' }, otherCultivar, standards)).toBe(true);
  });

  it('is true for the explicit other option', () => {
    expect(isCustomStandard({ cultivarStandard: 'other' }, cultivar, standards)).toBe(true);
  });

  it('is false when nothing is selected', () => {
    expect(isCustomStandard({ cultivarStandard: '' }, cultivar, standards)).toBe(false);
  });
});

function baseForm(): FormState {
  return {
    cultivarName: 'BRS Piatã',
    cultivarStandard: 'std-1',
    customPMS: null,
    plantationMethod: 'throw',
    plantationLineSpacing: '',
    purityPoint: '99',
    viability: '90',
    germination: '85',
    weightPerHectare: '15',
    pricePerKg: '25',
    quantityMode: 'weight',
    plantTarget: '',
  };
}

describe('isFormValid', () => {
  // Guards the crash where customPMS stayed null across a cultivar change and
  // validity wrongly passed.
  it('is false after switching to a cultivar with no recorded PMS, while customPMS is still null', () => {
    const form = baseForm();
    expect(form.customPMS).toBeNull();
    expect(isFormValid(form, otherCultivar, standards, 'pt')).toBe(false);
  });

  it('is true once a value is typed in for that same cultivar/standard pair', () => {
    const form = { ...baseForm(), customPMS: '9,5' };
    expect(isFormValid(form, otherCultivar, standards, 'pt')).toBe(true);
  });

  // The inverse: a cultivar with a recorded PMS must not require a stale typed value.
  it('is true for a cultivar with a recorded PMS even if customPMS is a stale non-null value', () => {
    const form = { ...baseForm(), customPMS: '' };
    expect(isFormValid(form, cultivar, standards, 'pt')).toBe(true);
  });

  it('accepts a blank kg/ha in target mode', () => {
    const form: FormState = { ...baseForm(), quantityMode: 'target', plantTarget: '30', weightPerHectare: '' };
    expect(isFormValid(form, cultivar, standards, 'pt')).toBe(true);
  });

  it('rejects a blank target in target mode', () => {
    const form: FormState = { ...baseForm(), quantityMode: 'target', plantTarget: '', weightPerHectare: '15' };
    expect(isFormValid(form, cultivar, standards, 'pt')).toBe(false);
  });

  it('still rejects a blank kg/ha in kg/ha mode', () => {
    expect(isFormValid({ ...baseForm(), weightPerHectare: '' }, cultivar, standards, 'pt')).toBe(false);
  });
});

describe('resolveQuantity', () => {
  it('leaves a kg/ha form untouched', () => {
    const form = baseForm();
    expect(resolveQuantity(form, cultivar, standards, 'pt')).toBe(form);
  });

  it('fills kg/ha from the target in target mode', () => {
    // PMS 12.5: 30 x 10 / (80 x .99 x .9 x .85) = 4.95, up to 5.
    const form: FormState = { ...baseForm(), quantityMode: 'target', plantTarget: '30', weightPerHectare: '' };
    expect(resolveQuantity(form, cultivar, standards, 'pt')?.weightPerHectare).toBe('5');
  });

  it('is null when the requirement cannot be computed', () => {
    const form: FormState = { ...baseForm(), quantityMode: 'target', plantTarget: '' };
    expect(resolveQuantity(form, cultivar, standards, 'pt')).toBeNull();
  });
});

// 40,4% purity is 40.4 PVS/m2; the old Math.round reported 40 and lost the .4.
const fractionalForm = {
  cultivarStandard: 'other',
  customPMS: '10',
  plantationMethod: 'throw',
  plantationLineSpacing: '',
  purityPoint: '40,4',
  viability: '100',
  germination: '100',
  weightPerHectare: '10',
  pricePerKg: '30',
} as never;

describe('computeRawResults', () => {
  it('keeps the fractional part the old rounding discarded', () => {
    const raw = computeRawResults(fractionalForm, 10, 'pt');
    expect(raw.pureAndViableSeedsPerM2).toBeCloseTo(40.4, 6);
    expect(raw.establishedPlantsPerM2).toBeCloseTo(40.4, 6);
  });

  it('agrees with calculateResults, which now stringifies without rounding', () => {
    const raw = computeRawResults(fractionalForm, 10, 'pt');
    const result = calculateResults(fractionalForm, cultivar, standards, 'pt');
    expect(Number(result.pureAndViableSeedsPerM2)).toBeCloseTo(raw.pureAndViableSeedsPerM2, 6);
    // Floating point renders '40.400000000000006': the point is that the .4 survives.
    // Views round for display only, so downstream percentages run on the full value.
    expect(result.pureAndViableSeedsPerM2).not.toBe('40');
    expect(Number(result.pureAndViableSeedsPerM2)).toBeCloseTo(40.4, 6);
  });
});
