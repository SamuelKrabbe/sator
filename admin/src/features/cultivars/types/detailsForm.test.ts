import { describe, it, expect } from 'vitest';
import {
  cleanDetailsDTO,
  detailsToForm,
  detailsFormError,
  emptyDetailsForm,
  type CultivarDetailsResponse,
} from '@/features/cultivars';

function details(overrides: Partial<CultivarDetailsResponse> = {}): CultivarDetailsResponse {
  return {
    id: 'details-1',
    cultivar_id: 'cultivar-1',
    ...overrides,
  };
}

describe('detailsToForm', () => {
  it('loads the field in the language the staff member originally typed, not pt', () => {
    const form = detailsToForm(
      details({
        growth_form: { pt: 'Touceira', en: 'Bunch grass', es: '', source_lang: 'en' },
      }),
    );

    expect(form.growth_form).toBe('Bunch grass');
  });

  it('selects the pt variant when that is what the staff member typed', () => {
    const form = detailsToForm(
      details({
        usage: { pt: 'Pastejo', en: 'Grazing', es: 'Pastoreo', source_lang: 'pt' },
      }),
    );

    expect(form.usage).toBe('Pastejo');
  });

  it('passes through a legacy bare-string field as-is', () => {
    const form = detailsToForm(details({ growth_form: 'Cespitosa' }));

    expect(form.growth_form).toBe('Cespitosa');
  });

  it('maps an absent field to null', () => {
    const form = detailsToForm(details({ growth_form: null }));

    expect(form.growth_form).toBeNull();
  });
});

describe('cleanDetailsDTO text', () => {
  const loaded = detailsToForm(
    details({
      growth_form: { pt: 'Touceira', en: 'Bunch', es: 'Macolla', source_lang: 'pt' },
      usage: { pt: 'Pastejo', en: 'Grazing', es: 'Pastoreo', source_lang: 'pt' },
    }),
  );

  it('leaves growth_form and usage out when they are unchanged from what was loaded', () => {
    const dto = cleanDetailsDTO({ ...loaded, rainfall_min_mm: 900 }, loaded);

    expect('growth_form' in dto).toBe(false);
    expect('usage' in dto).toBe(false);
    expect(dto.rainfall_min_mm).toBe(900);
  });

  it('sends only the text that changed', () => {
    const dto = cleanDetailsDTO({ ...loaded, usage: 'Corte' }, loaded);

    expect('growth_form' in dto).toBe(false);
    expect(dto.usage).toBe('Corte');
  });

  it('sends an empty string when a loaded text is cleared', () => {
    const dto = cleanDetailsDTO({ ...loaded, growth_form: '' }, loaded);

    expect(dto.growth_form).toBe('');
  });

  it('treats an untouched empty field as unchanged, whether null or empty', () => {
    const blank = emptyDetailsForm();
    const dto = cleanDetailsDTO({ ...blank, growth_form: '', usage: null }, blank);

    expect('growth_form' in dto).toBe(false);
    expect('usage' in dto).toBe(false);
  });

  it('sends text typed into a record that had none', () => {
    const blank = emptyDetailsForm();

    expect(cleanDetailsDTO({ ...blank, growth_form: 'Rizomatosa' }, blank).growth_form).toBe('Rizomatosa');
  });
});

describe('detailsFormError', () => {
  const base = emptyDetailsForm();

  it('accepts an empty form and well-formed values', () => {
    expect(detailsFormError(base)).toBeNull();
    expect(
      detailsFormError({
        ...base,
        height_cm: { lower: '80', upper: '120' },
        sowing_depth_cm: { lower: '2', upper: '2' },
        dry_matter_protein_percent: { lower: '8', upper: null },
        rainfall_min_mm: 800,
        ind_soil_fertility: 20,
      }),
    ).toBeNull();
  });

  it('flags a range whose lower bound exceeds its upper', () => {
    expect(detailsFormError({ ...base, height_cm: { lower: '120', upper: '80' } })).toBe('rangeInvertedError');
    expect(detailsFormError({ ...base, forage_production_ton_ms_ha_year: { lower: '12.5', upper: '3' } })).toBe('rangeInvertedError');
  });

  it('compares numerically, not as text', () => {
    expect(detailsFormError({ ...base, height_cm: { lower: '9', upper: '10' } })).toBeNull();
  });

  it('flags a decimal rainfall or indicator', () => {
    expect(detailsFormError({ ...base, rainfall_min_mm: 800.5 })).toBe('integerRequiredError');
    expect(detailsFormError({ ...base, ind_cold_tolerance: 3.5 })).toBe('integerRequiredError');
  });
});
