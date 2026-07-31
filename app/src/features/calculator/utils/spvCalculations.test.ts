import { describe, it, expect } from 'vitest';
import { getPMS, isCustomStandard, isFormValid } from './spvCalculations';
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
    expect(getPMS(cultivar, form, standards)).toBe(12.5);
  });

  it('falls back to the typed value when the standard has no record', () => {
    const form = { cultivarStandard: 'std-2', customPMS: '9,5' } as never;
    expect(getPMS(cultivar, form, standards)).toBe(9.5);
  });

  it('still supports the explicit other option', () => {
    const form = { cultivarStandard: 'other', customPMS: '7' } as never;
    expect(getPMS(cultivar, form, standards)).toBe(7);
  });

  it('returns 0 when nothing is selected', () => {
    const form = { cultivarStandard: '', customPMS: '' } as never;
    expect(getPMS(cultivar, form, standards)).toBe(0);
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
  };
}

describe('isFormValid', () => {
  // Regression for the Task 11 review finding: customPMS's null-ness used
  // to be the validity signal, but it's only synchronized on standard
  // changes (handleStandardChange), not cultivar changes — so switching
  // cultivar into a standard/cultivar pair with no recorded PMS left
  // customPMS === null and isFormValid wrongly returned true, which then
  // crashed calculateResults with "PMS inválido".
  it('is false after switching to a cultivar with no recorded PMS, while customPMS is still null', () => {
    const form = baseForm();
    expect(form.customPMS).toBeNull();
    expect(isFormValid(form, otherCultivar, standards)).toBe(false);
  });

  it('is true once a value is typed in for that same cultivar/standard pair', () => {
    const form = { ...baseForm(), customPMS: '9,5' };
    expect(isFormValid(form, otherCultivar, standards)).toBe(true);
  });

  // Inverse direction: switching to a cultivar that DOES have a recorded
  // PMS must not require a stale typed customPMS value left over from a
  // previous custom-standard selection.
  it('is true for a cultivar with a recorded PMS even if customPMS is a stale non-null value', () => {
    const form = { ...baseForm(), customPMS: '' };
    expect(isFormValid(form, cultivar, standards)).toBe(true);
  });
});
