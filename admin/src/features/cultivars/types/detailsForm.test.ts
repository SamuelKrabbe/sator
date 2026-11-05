import { describe, it, expect } from 'vitest';
import {
  applyPastoCertoRead,
  cleanDetailsDTO,
  detailsFieldErrors,
  detailsToForm,
  todayISO,
  type CultivarDetailsResponse,
  type DetailsSource,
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
  it('starts a blank record with one Embrapa citation checked today', () => {
    const form = detailsToForm(null, TODAY);
    expect(form.sources).toEqual([{ type: 'embrapa', title: null, url: null, checked_on: TODAY }]);
    expect(form.uses).toEqual([]);
    expect(form.drought_tolerance).toBeNull();
    expect(form.dm_yield_t_ha_year).toEqual({ lower: null, upper: null });
  });

  it('keeps what the record holds', () => {
    const form = detailsToForm(details({
      sources: [
        { type: 'unipasto', title: null, url: null, checked_on: '2025-01-02' },
        { type: 'other', title: 'Ficha', url: 'https://example.com/a', checked_on: null },
      ],
      drought_tolerance: 4,
      crude_protein_pct: { lower: '8', upper: '12' }, uses: ['pastejo'],
    }), TODAY);
    expect(form.sources.map((s) => s.type)).toEqual(['unipasto', 'other']);
    expect(form.sources[0].checked_on).toBe('2025-01-02');
    expect(form.drought_tolerance).toBe(4);
    expect(form.crude_protein_pct).toEqual({ lower: '8', upper: '12' });
    expect(form.uses).toEqual(['pastejo']);
  });

  // Registros em cache são de antes da remodelagem e não trazem nenhum dos campos novos.
  it('reads a record without the new fields as blank', () => {
    const form = detailsToForm(details(), TODAY);
    expect(form.growth_cycle).toBeNull();
    expect(form.sowing_depth_cm).toEqual({ lower: null, upper: null });
  });

  // Um registro gravado sem fontes continua assim: o padrão é só para formulário em branco.
  it('does not invent a source for a record that has none', () => {
    expect(detailsToForm(details(), TODAY).sources).toEqual([]);
    expect(detailsToForm(details({ sources: [] }), TODAY).sources).toEqual([]);
  });
});

describe('cleanDetailsDTO', () => {
  it('sends every field, an empty range as null and blank text as null', () => {
    const dto = cleanDetailsDTO({
      ...detailsToForm(null, TODAY),
      sources: [
        { type: 'embrapa', title: '   ', url: ' https://example.com/a ', checked_on: ' 2026-10-20 ' },
        { type: 'other', title: ' Ficha ', url: '', checked_on: '  ' },
      ],
      seeding_rate_kg_spv_ha: { lower: ' 3 ', upper: '' },
    });
    expect(dto.dm_yield_t_ha_year).toBeNull();
    expect(dto.seeding_rate_kg_spv_ha).toEqual({ lower: '3', upper: null });
    expect(dto.sources).toEqual([
      { type: 'embrapa', title: null, url: 'https://example.com/a', checked_on: '2026-10-20' },
      { type: 'other', title: 'Ficha', url: null, checked_on: null },
    ]);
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

  // A API lê estes como decimais simples: um valor que ela não lê vira um 400 sem código.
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

  // O input transforma 1,5 em 1.5 antes de chegar ao formulário.
  it.each(['1.5', '12', '-50', '.5', '5.', ' 3 '])('accepts %s', (value) => {
    expect(detailsFieldErrors({ ...blank, daily_gain_g: { lower: value, upper: null } })).toEqual({});
  });

  it('caps protein at 100%', () => {
    expect(detailsFieldErrors({ ...blank, crude_protein_pct: { lower: '8', upper: '120' } }))
      .toEqual({ crude_protein_pct: 'percentOutOfRangeError' });
  });

  const entry = (over: Partial<DetailsSource> = {}): DetailsSource => ({ type: 'other', title: null, url: null, checked_on: null, ...over });

  it('wants an http link and a title the API can store, per entry', () => {
    expect(detailsFieldErrors({ ...blank, sources: [entry({ url: 'pastocerto.com/details/x' })] }))
      .toEqual({ 'sources.0.url': 'invalidSourceUrlError' });
    expect(detailsFieldErrors({ ...blank, sources: [entry({ title: 'é'.repeat(200) })] })).toEqual({});
    expect(detailsFieldErrors({ ...blank, sources: [entry({ title: 'é'.repeat(201) })] }))
      .toEqual({ 'sources.0.title': 'sourceTitleTooLongError' });
  });

  it('names the entry at fault and leaves its neighbours clean', () => {
    const sources = [entry({ url: 'https://example.com' }), entry({ url: 'ftp://x' }), entry({ title: 'é'.repeat(201) })];
    expect(detailsFieldErrors({ ...blank, sources })).toEqual({
      'sources.1.url': 'invalidSourceUrlError',
      'sources.2.title': 'sourceTitleTooLongError',
    });
  });

  it('allows ten sources and flags the eleventh', () => {
    expect(detailsFieldErrors({ ...blank, sources: Array.from({ length: 10 }, () => entry()) })).toEqual({});
    expect(detailsFieldErrors({ ...blank, sources: Array.from({ length: 11 }, () => entry()) }))
      .toEqual({ sources: 'tooManySourcesError' });
  });
});

describe('applyPastoCertoRead', () => {
  it('cites the page with its accents readable, as staff pasted it from the browser', () => {
    const { form } = applyPastoCertoRead(detailsToForm(null), read({
      source_url: 'https://www.pastocerto.com/details/58/BRS-Carin%C3%A1s',
    }), TODAY);

    expect(form.sources[0].url).toBe('https://www.pastocerto.com/details/58/BRS-Carinás');
  });

  it('fills what the page had, marks it and cites the page', () => {
    const { form, filled } = applyPastoCertoRead(detailsToForm(null, '2026-01-01'), read({
      values: { drought_tolerance: 4, dm_yield_t_ha_year: { lower: '8', upper: '20' }, propagation: 'seed' },
    }), TODAY);

    expect(form.drought_tolerance).toBe(4);
    expect(form.dm_yield_t_ha_year).toEqual({ lower: '8', upper: '20' });
    expect(form.propagation).toBe('seed');
    expect(form.sources).toEqual([
      { type: 'embrapa', title: 'Pasto Certo', url: 'https://www.pastocerto.com/details/marandu', checked_on: TODAY },
    ]);
    expect([...filled].sort()).toEqual(['dm_yield_t_ha_year', 'drought_tolerance', 'propagation', 'sources']);
  });

  it('puts the page first, replaces an earlier Pasto Certo citation and keeps the others in order', () => {
    const unipasto: DetailsSource = { type: 'unipasto', title: 'Ficha', url: 'https://unipasto.com.br/x', checked_on: '2025-03-01' };
    const manual: DetailsSource = { type: 'other', title: 'Livro', url: null, checked_on: null };
    const start = {
      ...detailsToForm(null, TODAY),
      sources: [
        unipasto,
        { type: 'embrapa' as const, title: 'Pasto Certo', url: 'https://www.pastocerto.com/details/old', checked_on: '2024-01-01' },
        manual,
      ],
    };
    const { form } = applyPastoCertoRead(start, read(), TODAY);

    expect(form.sources).toEqual([
      { type: 'embrapa', title: 'Pasto Certo', url: 'https://www.pastocerto.com/details/marandu', checked_on: TODAY },
      unipasto,
      manual,
    ]);
  });

  it('drops the blank placeholder entry of a new form rather than leaving it as an empty second source', () => {
    const { form } = applyPastoCertoRead(detailsToForm(null, TODAY), read(), TODAY);
    expect(form.sources).toHaveLength(1);
  });

  it('keeps a Unipasto citation that has only a date: the type alone names who published it', () => {
    const bare: DetailsSource = { type: 'unipasto', title: null, url: null, checked_on: '2025-01-02' };
    const start = {
      ...detailsToForm(null, TODAY),
      sources: [bare, { type: 'other' as const, title: null, url: null, checked_on: '2025-01-02' }],
    };
    const { form } = applyPastoCertoRead(start, read(), TODAY);
    expect(form.sources.slice(1)).toEqual([bare]);
  });

  it('does not touch the form it was given', () => {
    const start = detailsToForm(null, TODAY);
    applyPastoCertoRead(start, read(), '2030-01-01');
    expect(start.sources).toEqual([{ type: 'embrapa', title: null, url: null, checked_on: TODAY }]);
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
