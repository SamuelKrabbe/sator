import { describe, it, expect, vi } from 'vitest';
import { DetailsForm } from './DetailsForm';
import {
  detailsToForm,
  emptyDetailsForm,
  type CultivarDetailsResponse,
  type CultivarDetailsRequest,
} from '@/features/cultivars';
import { render, screen, fireEvent } from '@/test/utils';
import { dictionaries, lookup } from '@/i18n';

// The test harness's LanguageProvider is pinned to pt (see @/test/utils),
// so resolve labels through the same dictionary rather than hardcoding
// Portuguese copy that could silently drift from src/i18n/translations/pt.ts.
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

  // R5: growth_form/usage used to send `e.target.value || null`, and under
  // the backend's COALESCE idiom `null` means "leave the column unchanged" —
  // so clearing either field has never actually cleared it. They must now
  // send the empty string through unchanged.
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
