import { describe, it, expect } from 'vitest';
import {
  applyPastoCertoRead,
  cleanDetailsDTO,
  detailsFieldErrors,
  detailsToForm,
  todayISO,
  type CultivarDetailsResponse,
  type PastoCertoReadResult,
} from '@/features/cultivars';

const TODAY = '2026-10-20';

function details(overrides: Partial<CultivarDetailsResponse> = {}): CultivarDetailsResponse {
  return { id: 'details-1', cultivar_id: 'cultivar-1', ...overrides };
}

function read(overrides: Partial<PastoCertoReadResult> = {}): PastoCertoReadResult {
  return {
    common_name: 'Braquiária',
    cultivar: 'Marandu',
    source_url: 'https://www.pastocerto.com/details/marandu',
    values: {},
    missing: [],
    unrecognised: [],
    ...overrides,
  };
}

describe('todayISO', () => {
  it('names the local day, not the UTC one', () => {
    expect(todayISO(new Date(2026, 9, 20, 23, 30))).toBe('2026-10-20');
  });
});

describe('detailsToForm', () => {
  it('starts a blank record cited to Embrapa and checked today', () => {
    const form = detailsToForm(null, TODAY);
    expect(form.source).toBe('embrapa');
    expect(form.source_checked_on).toBe(TODAY);
    expect(form.uses).toEqual([]);
    expect(form.drought_tolerance).toBeNull();
    expect(form.dm_yield_t_ha_year).toEqual({ lower: null, upper: null });
  });

  it('keeps what the record holds', () => {
    const form = detailsToForm(details({
      source: 'unipasto', source_checked_on: '2025-01-02', drought_tolerance: 4,
      crude_protein_pct: { lower: '8', upper: '12' }, uses: ['pastejo'],
    }), TODAY);
    expect(form.source).toBe('unipasto');
    expect(form.source_checked_on).toBe('2025-01-02');
    expect(form.drought_tolerance).toBe(4);
    expect(form.crude_protein_pct).toEqual({ lower: '8', upper: '12' });
    expect(form.uses).toEqual(['pastejo']);
  });

  // Cached records predate the remodel and carry none of the new fields.
  it('reads a record without the new fields as blank', () => {
    const form = detailsToForm(details(), TODAY);
    expect(form.growth_cycle).toBeNull();
    expect(form.sowing_depth_cm).toEqual({ lower: null, upper: null });
  });
});

describe('cleanDetailsDTO', () => {
  it('sends every field, an empty range as null and blank text as null', () => {
    const dto = cleanDetailsDTO({
      ...detailsToForm(null, TODAY),
      source_title: '   ',
      source_url: ' https://example.com/a ',
      seeding_rate_kg_spv_ha: { lower: ' 3 ', upper: '' },
    });
    expect(dto.dm_yield_t_ha_year).toBeNull();
    expect(dto.seeding_rate_kg_spv_ha).toEqual({ lower: '3', upper: null });
    expect(dto.source_title).toBeNull();
    expect(dto.source_url).toBe('https://example.com/a');
    expect(dto).toHaveProperty('shade_tolerance', null);
  });

  it('orders uses canonically whatever order they were ticked in', () => {
    const dto = cleanDetailsDTO({ ...detailsToForm(null, TODAY), uses: ['silagem', 'pastejo'] });
    expect(dto.uses).toEqual(['pastejo', 'silagem']);
  });
});

describe('detailsFieldErrors', () => {
  const blank = detailsToForm(null, TODAY);

  it('passes a blank form', () => {
    expect(detailsFieldErrors(blank)).toEqual({});
  });

  it('flags an inverted range, and a pair that only touches is fine', () => {
    expect(detailsFieldErrors({ ...blank, dm_yield_t_ha_year: { lower: '12.5', upper: '3' } }))
      .toEqual({ dm_yield_t_ha_year: 'rangeInvertedError' });
    expect(detailsFieldErrors({ ...blank, dm_yield_t_ha_year: { lower: '9', upper: '9' } })).toEqual({});
  });

  it('refuses a negative value except on daily gain', () => {
    expect(detailsFieldErrors({ ...blank, sowing_depth_cm: { lower: '-1', upper: '2' } }))
      .toEqual({ sowing_depth_cm: 'rangeNegativeError' });
    expect(detailsFieldErrors({ ...blank, daily_gain_g: { lower: '-50', upper: '600' } })).toEqual({});
  });

  // The API parses these as plain decimals: a form value it cannot read is an uncoded 400.
  it.each(['1a', '-', '1e3', '1.5-2', '0x10', 'Infinity'])('flags %s as not a number the API reads', (value) => {
    expect(detailsFieldErrors({ ...blank, sowing_depth_cm: { lower: value, upper: null } }))
      .toEqual({ sowing_depth_cm: 'invalidNumberError' });
    expect(detailsFieldErrors({ ...blank, sowing_depth_cm: { lower: null, upper: value } }))
      .toEqual({ sowing_depth_cm: 'invalidNumberError' });
  });

  it('flags the unreadable value of a range that is also inverted or negative', () => {
    expect(detailsFieldErrors({ ...blank, daily_gain_g: { lower: '1a', upper: '-5' } }))
      .toEqual({ daily_gain_g: 'invalidNumberError' });
  });

  // The input turns 1,5 into 1.5 before it reaches the form.
  it.each(['1.5', '12', '-50', '.5', '5.', ' 3 '])('accepts %s', (value) => {
    expect(detailsFieldErrors({ ...blank, daily_gain_g: { lower: value, upper: null } })).toEqual({});
  });

  it('caps protein at 100%', () => {
    expect(detailsFieldErrors({ ...blank, crude_protein_pct: { lower: '8', upper: '120' } }))
      .toEqual({ crude_protein_pct: 'percentOutOfRangeError' });
  });

  it('wants an http link and a title the API can store', () => {
    expect(detailsFieldErrors({ ...blank, source_url: 'pastocerto.com/details/x' }))
      .toEqual({ source_url: 'invalidSourceUrlError' });
    expect(detailsFieldErrors({ ...blank, source_title: 'é'.repeat(200) })).toEqual({});
    expect(detailsFieldErrors({ ...blank, source_title: 'é'.repeat(201) }))
      .toEqual({ source_title: 'sourceTitleTooLongError' });
  });
});

describe('applyPastoCertoRead', () => {
  it('cites the page with its accents readable, as staff pasted it from the browser', () => {
    const { form } = applyPastoCertoRead(detailsToForm(null), read({
      source_url: 'https://www.pastocerto.com/details/58/BRS-Carin%C3%A1s',
    }), TODAY);

    expect(form.source_url).toBe('https://www.pastocerto.com/details/58/BRS-Carinás');
  });

  it('fills what the page had, marks it and cites the page', () => {
    const { form, filled } = applyPastoCertoRead(detailsToForm(null, '2026-01-01'), read({
      values: { drought_tolerance: 4, dm_yield_t_ha_year: { lower: '8', upper: '20' }, propagation: 'seed' },
    }), TODAY);

    expect(form.drought_tolerance).toBe(4);
    expect(form.dm_yield_t_ha_year).toEqual({ lower: '8', upper: '20' });
    expect(form.propagation).toBe('seed');
    expect(form.source_title).toBe('Pasto Certo');
    expect(form.source_url).toBe('https://www.pastocerto.com/details/marandu');
    expect(form.source_checked_on).toBe(TODAY);
    expect([...filled].sort()).toEqual([
      'dm_yield_t_ha_year', 'drought_tolerance', 'propagation',
      'source', 'source_checked_on', 'source_title', 'source_url',
    ]);
  });

  it('clears a field the page lacks or garbles, and leaves the rest alone', () => {
    const start = {
      ...detailsToForm(null, TODAY),
      cold_tolerance: 3, shade_tolerance: 2, growth_cycle: 'perene' as const,
      sowing_depth_cm: { lower: '1', upper: '2' },
    };
    const { form, filled } = applyPastoCertoRead(start, read({
      missing: ['cold_tolerance'],
      unrecognised: [{ field: 'sowing_depth_cm', label: 'Profundidade', value: 'rasa' }],
    }), TODAY);

    expect(form.cold_tolerance).toBeNull();
    expect(form.sowing_depth_cm).toEqual({ lower: null, upper: null });
    expect(form.shade_tolerance).toBe(2);
    expect(form.growth_cycle).toBe('perene');
    expect(filled.has('cold_tolerance')).toBe(false);
  });

  it('adds a use the page ticks and drops one it unticks, keeping the others', () => {
    const { form } = applyPastoCertoRead(
      { ...detailsToForm(null, TODAY), uses: ['pastejo', 'feno'] },
      read({ values: { uses: { silagem: true, feno: false } } }),
      TODAY,
    );
    expect(form.uses).toEqual(['pastejo', 'silagem']);
  });
});
