import { describe, it, expect, vi } from 'vitest';
import { DetailsForm } from './DetailsForm';
import {
  cleanDetailsDTO,
  detailsToForm,
  detailsFormError,
  emptyDetailsForm,
  type CultivarDetailsResponse,
  type CultivarDetailsRequest,
} from '@/features/cultivars';
import { render, screen, fireEvent } from '@/test/utils';
import { dictionaries, lookup } from '@/i18n';

// Resolve labels through the same dictionary rather than hardcoding copy that could
// drift from the translations.
const growthFormLabel = lookup(dictionaries.pt, 'cultivarsDetails.growthForm');
const usageLabel = lookup(dictionaries.pt, 'cultivarsDetails.usage');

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

describe('DetailsForm', () => {
  it("renders the value the mapper produced — the staff member's original language", () => {
    const form = detailsToForm(
      details({
        growth_form: { pt: 'Touceira', en: 'Bunch grass', es: '', source_lang: 'en' },
      }),
    );

    render(<DetailsForm form={form} onChange={vi.fn()} />);

    expect(screen.getByLabelText(growthFormLabel)).toHaveValue('Bunch grass');
  });

  // These used to send null on clear, which COALESCE reads as "leave unchanged", so
  // clearing never cleared. They must send the empty string through.
  it('sends an empty string, not null, when a field is cleared', () => {
    const onChange = vi.fn();
    const form: CultivarDetailsRequest = { ...emptyDetailsForm(), growth_form: 'Touceira' };

    render(<DetailsForm form={form} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText(growthFormLabel), { target: { value: '' } });

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ growth_form: '' }));
  });

  it('sends an empty string, not null, when usage is cleared', () => {
    const onChange = vi.fn();
    const form: CultivarDetailsRequest = { ...emptyDetailsForm(), usage: 'Pastejo' };

    render(<DetailsForm form={form} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText(usageLabel), { target: { value: '' } });

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ usage: '' }));
  });
});

// Every resend of unchanged text re-runs DeepL (up to six calls), so an outage would
// block a range-only edit with a 502.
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

describe('DetailsForm validation', () => {
  it('shows the translated message for an inverted range and keeps whole-number steps', () => {
    const form: CultivarDetailsRequest = { ...emptyDetailsForm(), height_cm: { lower: '120', upper: '80' } };

    render(<DetailsForm form={form} onChange={vi.fn()} error="rangeInvertedError" />);

    expect(screen.getByRole('alert')).toHaveTextContent(lookup(dictionaries.pt, 'cultivarsDetails.rangeInvertedError'));
    expect(screen.getByLabelText(lookup(dictionaries.pt, 'cultivarsDetails.minRainfallMm'))).toHaveAttribute('step', '1');
  });

  it('renders no alert when the form is valid', () => {
    render(<DetailsForm form={emptyDetailsForm()} onChange={vi.fn()} error={null} />);

    expect(screen.queryByRole('alert')).toBeNull();
  });
});
