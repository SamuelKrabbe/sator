import { describe, it, expect } from 'vitest';
import {
  applyFileDetails,
  buildDetailsFile,
  buildSingleDetailsFile,
  detailsFileName,
  detailsToForm,
  parseDetailsFile,
  pickEntryForCultivar,
  planImport,
  readDetails,
  toDetailsRequest,
  type CultivarDetailsResponse,
  type CultivarResponse,
  type CultivarWithDetailsResponse,
  type RawEntry,
} from '@/features/cultivars';

const NOW = new Date('2026-10-20T15:30:00Z');
const SPECIES = ['Urochloa brizantha', 'Megathyrsus maximus'];

function cultivar(name: string, extra: Partial<CultivarResponse> = {}): CultivarResponse {
  return {
    id: `id-${name}`, name, created_by: 'u', updated_by: 'u', created_at: '', updated_at: '',
    is_brs: false, species: null, species_genus: null, species_label: null, ...extra,
  };
}

function withDetails(name: string, details: Partial<CultivarDetailsResponse> | null, extra: Partial<CultivarResponse> = {}): CultivarWithDetailsResponse {
  const c = cultivar(name, extra);
  return { ...c, details: details && { id: `d-${name}`, cultivar_id: c.id, created_by: 'u', ...details } };
}

function raw(name: unknown, extra: Partial<RawEntry> = {}): RawEntry {
  return { label: String(name), name, is_brs: false, species: null, details: null, ...extra };
}

const FILLED = {
  uses: ['pastejo'], growth_cycle: 'perene',
  sources: [{ type: 'embrapa', title: 'Pasto Certo', url: 'https://www.pastocerto.com/details/zuri', checked_on: '2026-10-20' }],
  drought_tolerance: 4, dm_yield_t_ha_year: { lower: '8', upper: '20' },
} as const;

describe('toDetailsRequest', () => {
  it('sends every key of the request and none of the record bookkeeping', () => {
    const dto = toDetailsRequest({ ...FILLED, uses: ['pastejo'], id: 'x', created_by: 'u' } as never);
    expect(dto).not.toHaveProperty('id');
    expect(dto).not.toHaveProperty('created_by');
    expect(dto.drought_tolerance).toBe(4);
    expect(dto.cold_tolerance).toBeNull();
    expect(dto.sowing_depth_cm).toBeNull();
    expect(dto.dm_yield_t_ha_year).toEqual({ lower: '8', upper: '20' });
  });

  // detailsToForm começa um formulário em branco com uma citação Embrapa para a equipe preencher; um arquivo mantém o que tem.
  it('does not invent a source the record lacks', () => {
    expect(toDetailsRequest({}).sources).toEqual([]);
  });

  it('keeps the sources in the order the record has them', () => {
    const dto = toDetailsRequest({
      sources: [
        { type: 'unipasto', title: ' B ', url: null, checked_on: null },
        { type: 'embrapa', title: 'A', url: null, checked_on: null },
      ],
    });
    expect(dto.sources.map((s) => s.title)).toEqual(['B', 'A']);
  });
});

describe('buildDetailsFile', () => {
  it('lists every cultivar by name, details null when it has none, in the request shape', () => {
    const file = buildDetailsFile([
      withDetails('Zuri', { ...FILLED, id: 'dz' } as never, { is_brs: true, species: 'Megathyrsus maximus' }),
      withDetails('Marandu', null, { species: 'Urochloa brizantha' }),
      withDetails('Aruanã', { sources: [{ type: 'unipasto', title: null, url: null, checked_on: null }] }),
    ], NOW);

    expect(file.format).toBe('sator-cultivar-details');
    expect(file.version).toBe(2);
    expect(file.exported_at).toBe('2026-10-20T15:30:00.000Z');
    expect(file.cultivars.map((c) => c.name)).toEqual(['Aruanã', 'Marandu', 'Zuri']);
    expect(file.cultivars[1]).toEqual({ name: 'Marandu', is_brs: false, species: 'Urochloa brizantha', details: null });
    expect(file.cultivars[2].is_brs).toBe(true);
    expect(file.cultivars[2].details?.dm_yield_t_ha_year).toEqual({ lower: '8', upper: '20' });
    expect(file.cultivars[2].details).not.toHaveProperty('id');
  });

  it('exports the one cultivar as the same envelope', () => {
    const file = buildSingleDetailsFile(withDetails('Zuri', { ...FILLED } as never, { is_brs: true }), NOW);
    expect(file.format).toBe('sator-cultivar-details');
    expect(file.cultivars).toHaveLength(1);
    expect(file.cultivars[0]).toMatchObject({ name: 'Zuri', is_brs: true });
    expect(file.cultivars[0].details?.drought_tolerance).toBe(4);
  });
});

describe('detailsFileName', () => {
  it('names the local day', () => {
    expect(detailsFileName(new Date(2026, 9, 20, 23, 30))).toBe('detalhes-cultivares-2026-10-20.json');
  });

  it('slugs a single cultivar into the name', () => {
    expect(detailsFileName(new Date(2026, 9, 20), 'Aruanã Verde')).toBe('detalhes-aruana-verde-2026-10-20.json');
  });
});

describe('parseDetailsFile', () => {
  const envelope = (over: Record<string, unknown> = {}) => JSON.stringify({
    format: 'sator-cultivar-details', version: 2, exported_at: '', cultivars: [], ...over,
  });

  it('rejects text that is not JSON', () => {
    expect(parseDetailsFile('nome;valor')).toEqual({ ok: false, error: 'notJson' });
  });

  it('rejects another JSON document', () => {
    expect(parseDetailsFile(JSON.stringify({ hello: 1 }))).toMatchObject({ ok: false, error: 'wrongFormat' });
    expect(parseDetailsFile('[1]')).toMatchObject({ ok: false, error: 'wrongFormat' });
    expect(parseDetailsFile(envelope({ format: 'other' }))).toMatchObject({ ok: false, error: 'wrongFormat' });
  });

  it('rejects any version but 2 and says which, a v1 file included', () => {
    expect(parseDetailsFile(envelope({ version: 1 }))).toEqual({ ok: false, error: 'wrongVersion', version: 1 });
    expect(parseDetailsFile(envelope({ version: 3 }))).toEqual({ ok: false, error: 'wrongVersion', version: 3 });
    expect(parseDetailsFile(envelope({ version: undefined }))).toMatchObject({ ok: false, error: 'wrongVersion' });
  });

  it('rejects a list that is not a list, and an empty one', () => {
    expect(parseDetailsFile(envelope({ cultivars: {} }))).toMatchObject({ ok: false, error: 'malformed' });
    expect(parseDetailsFile(envelope({ cultivars: [] }))).toMatchObject({ ok: false, error: 'empty' });
  });

  it('refuses a file with more entries than the review can list', () => {
    const many = Array.from({ length: 1001 }, (_, i) => ({ name: `C${i}` }));
    expect(parseDetailsFile(envelope({ cultivars: many }))).toMatchObject({ ok: false, error: 'tooMany' });
  });

  it('keeps entries as read, labelling an unnamed one by position', () => {
    const parsed = parseDetailsFile(envelope({
      cultivars: [{ name: 'Zuri', is_brs: true, species: null, details: null }, 'x', { is_brs: true }],
    }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.entries.map((e) => e.label)).toEqual(['Zuri', '#2', '#3']);
    expect(parsed.entries[0]).toMatchObject({ name: 'Zuri', is_brs: true, species: null });
    expect(parsed.entries[1].name).toBeUndefined();
  });
});

describe('readDetails', () => {
  it('reads a whole export and drops keys it does not know', () => {
    const read = readDetails({ ...toDetailsRequest(FILLED as never), surprise: 1 });
    expect(read.ok).toBe(true);
    if (read.ok) expect(read.details).not.toHaveProperty('surprise');
  });

  it('keeps only the keys present, so a partial file leaves the rest alone', () => {
    const read = readDetails({ drought_tolerance: 5 });
    expect(read).toEqual({ ok: true, details: { drought_tolerance: 5 } });
  });

  it.each([
    ['a scale outside 1-5', { drought_tolerance: 9 }, 'drought_tolerance'],
    ['a fractional scale', { drought_tolerance: 2.5 }, 'drought_tolerance'],
    ['a scale as text', { drought_tolerance: '3' }, 'drought_tolerance'],
    ['an unknown use', { uses: ['pastejo', 'queijo'] }, 'uses'],
    ['uses that is not a list', { uses: 'pastejo' }, 'uses'],
    ['an unknown cycle', { growth_cycle: 'bienal' }, 'growth_cycle'],
    ['an unknown propagation', { propagation: 'cutting' }, 'propagation'],
    ['sources that is not a list', { sources: 'embrapa' }, 'sources'],
    ['a source that is not an object', { sources: ['embrapa'] }, 'sources'],
    ['a source of an unknown type', { sources: [{ type: 'wikipedia' }] }, 'sources'],
    ['a source with no type', { sources: [{ title: 'x' }] }, 'sources'],
    ['more than ten sources', { sources: Array.from({ length: 11 }, () => ({ type: 'other' })) }, 'sources'],
    ['a range that is not an object', { dm_yield_t_ha_year: '8-20' }, 'dm_yield_t_ha_year'],
    ['a range bound that is not text', { dm_yield_t_ha_year: { lower: {}, upper: null } }, 'dm_yield_t_ha_year'],
    ['a source date that does not exist', { sources: [{ type: 'other', checked_on: '2026-02-31' }] }, 'sources'],
    ['a source date in another shape', { sources: [{ type: 'other', checked_on: '20/10/2026' }] }, 'sources'],
    ['a source title that is not text', { sources: [{ type: 'other', title: 3 }] }, 'sources'],
    ['a source link that is not text', { sources: [{ type: 'other', url: {} }] }, 'sources'],
  ])('refuses %s', (_label, input, field) => {
    expect(readDetails(input)).toEqual({ ok: false, issue: { code: 'invalidValue', field } });
  });

  it('reads sources in order, keeping only their four keys and reading a missing text as null', () => {
    const read = readDetails({
      sources: [
        { type: 'unipasto', title: 'Ficha', url: 'https://unipasto.com.br/x', checked_on: '2026-02-28', extra: 1 },
        { type: 'other' },
      ],
    });
    expect(read).toEqual({
      ok: true,
      details: {
        sources: [
          { type: 'unipasto', title: 'Ficha', url: 'https://unipasto.com.br/x', checked_on: '2026-02-28' },
          { type: 'other', title: null, url: null, checked_on: null },
        ],
      },
    });
  });

  it('reads a null sources as an empty list, which clears them', () => {
    expect(readDetails({ sources: null })).toEqual({ ok: true, details: { sources: [] } });
  });

  it('ignores the single-source keys of a version 1 file', () => {
    expect(readDetails({ source: 'embrapa', source_title: 'x' })).toEqual({ ok: true, details: {} });
  });

  it('refuses details that are not an object', () => {
    expect(readDetails('x')).toEqual({ ok: false, issue: { code: 'notObject' } });
    expect(readDetails([])).toEqual({ ok: false, issue: { code: 'notObject' } });
  });
});

describe('planImport', () => {
  const local = [
    withDetails('Marandu', null, { is_brs: false, species: 'Urochloa brizantha' }),
    withDetails('Zuri', { ...FILLED } as never, { is_brs: true, species: 'Megathyrsus maximus' }),
    withDetails('Aruana', null),
  ];
  const zuriDetails = toDetailsRequest({ ...FILLED } as never);

  it('matches by name ignoring case, outer space and Unicode form', () => {
    const decomposed = 'Aruanã'.normalize('NFD');
    const plan = planImport([
      raw('  MARANDU ', { details: zuriDetails }),
      raw('zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { ...zuriDetails, drought_tolerance: 2 } }),
      raw(decomposed),
    ], [...local, withDetails('Aruanã', null)], SPECIES);

    expect(plan.invalid).toEqual([]);
    const byName = Object.fromEntries(plan.entries.map((e) => [e.existing?.name, e]));
    expect(byName['Marandu'].existing?.id).toBe('id-Marandu');
    expect(byName['Zuri'].existing?.id).toBe('id-Zuri');
    expect(plan.entries.every((e) => e.create === null)).toBe(true);
  });

  it('creates details the first time and replaces them when there are some', () => {
    const plan = planImport([
      raw('Marandu', { species: 'Urochloa brizantha', details: zuriDetails }),
      raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { ...zuriDetails, drought_tolerance: 2 } }),
    ], local, SPECIES);

    const byName = Object.fromEntries(plan.entries.map((e) => [e.name, e]));
    expect(byName['Marandu'].detailsAction).toBe('create');
    expect(byName['Zuri'].detailsAction).toBe('update');
    expect(byName['Zuri'].details?.drought_tolerance).toBe(2);
    expect(byName['Zuri'].patch).toBeNull();
  });

  it('sends the whole record, filling what a partial file lacks with null', () => {
    const plan = planImport([raw('Marandu', { species: 'Urochloa brizantha', details: { drought_tolerance: 5 } })], local, SPECIES);
    expect(plan.entries[0].details?.drought_tolerance).toBe(5);
    expect(plan.entries[0].details?.cold_tolerance).toBeNull();
    expect(plan.entries[0].details?.uses).toEqual([]);
    expect(plan.entries[0].details?.sources).toEqual([]);
  });

  it('keeps what the record has where a partial file is silent', () => {
    const plan = planImport([raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { cold_tolerance: 2 } })], local, SPECIES);
    const [entry] = plan.entries;
    expect(entry.detailsAction).toBe('update');
    expect(entry.details?.cold_tolerance).toBe(2);
    expect(entry.details?.drought_tolerance).toBe(4);
    expect(entry.details?.dm_yield_t_ha_year).toEqual({ lower: '8', upper: '20' });
    expect(entry.details?.sources[0].title).toBe('Pasto Certo');
  });

  it('replaces the stored sources with the file list, clears them on null and keeps them when omitted', () => {
    const entry = (details: object) => planImport([
      raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details }),
    ], local, SPECIES);

    const replaced = entry({ sources: [{ type: 'unipasto', title: 'Ficha', url: null, checked_on: null }] });
    expect(replaced.entries[0].detailsAction).toBe('update');
    expect(replaced.entries[0].details?.sources).toEqual([{ type: 'unipasto', title: 'Ficha', url: null, checked_on: null }]);

    const cleared = entry({ sources: null });
    expect(cleared.entries[0].details?.sources).toEqual([]);
    expect(cleared.entries[0].details?.drought_tolerance).toBe(4);

    expect(entry({ cold_tolerance: 2 }).entries[0].details?.sources).toEqual(zuriDetails.sources);
  });

  it('sees a reordered source list as a change', () => {
    const a = { type: 'embrapa', title: 'A', url: null, checked_on: null } as const;
    const b = { type: 'unipasto', title: 'B', url: null, checked_on: null } as const;
    const stored = [withDetails('Zuri', { ...FILLED, sources: [a, b] } as never, { is_brs: true, species: 'Megathyrsus maximus' })];
    const plan = (sources: unknown[]) => planImport([
      raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { sources } }),
    ], stored, SPECIES);

    expect(plan([a, b]).unchanged).toBe(1);
    expect(plan([b, a]).entries[0].detailsAction).toBe('update');
  });

  it('sees a change in a range bound alone', () => {
    const plan = planImport([
      raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { ...zuriDetails, dm_yield_t_ha_year: { lower: '8', upper: '21' } } }),
    ], local, SPECIES);
    expect(plan.entries[0]?.detailsAction).toBe('update');
  });

  it('leaves details alone when the file has none, and never deletes', () => {
    const plan = planImport([raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: null })], local, SPECIES);
    expect(plan.entries).toEqual([]);
    expect(plan.unchanged).toBe(1);
  });

  it('counts a cultivar already identical as unchanged, so a second run writes nothing', () => {
    const plan = planImport([
      raw('Marandu', { species: 'Urochloa brizantha' }),
      raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: zuriDetails }),
    ], local, SPECIES);
    expect(plan.entries).toEqual([]);
    expect(plan.unchanged).toBe(2);
  });

  it('reads 8 and 8.0 as the same number, as the server may hand either back', () => {
    const plan = planImport([
      raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { ...zuriDetails, dm_yield_t_ha_year: { lower: '8.0', upper: '20.00' } } }),
    ], local, SPECIES);
    expect(plan.unchanged).toBe(1);
  });

  it('plans a new cultivar with its identity and details', () => {
    const plan = planImport([raw('Mombaça', { is_brs: true, species: 'Megathyrsus maximus', details: zuriDetails })], local, SPECIES);
    expect(plan.entries).toHaveLength(1);
    const [entry] = plan.entries;
    expect(entry.existing).toBeNull();
    expect(entry.create).toEqual({ name: 'Mombaça', is_brs: true, species: 'Megathyrsus maximus' });
    expect(entry.detailsAction).toBe('create');
    expect(entry.nearMiss).toBeNull();
  });

  it('shows is_brs and species as old and new, and patches only what changed', () => {
    const plan = planImport([raw('Marandu', { is_brs: true, species: 'Megathyrsus maximus' })], local, SPECIES);
    const [entry] = plan.entries;
    expect(entry.changes).toEqual([
      { field: 'is_brs', from: false, to: true },
      { field: 'species', from: 'Urochloa brizantha', to: 'Megathyrsus maximus' },
    ]);
    expect(entry.patch).toEqual({ is_brs: true, species: 'Megathyrsus maximus' });

    const onlyBrs = planImport([raw('Marandu', { is_brs: true, species: 'Urochloa brizantha' })], local, SPECIES);
    expect(onlyBrs.entries[0].patch).toEqual({ is_brs: true });
  });

  // O PATCH lê species null como "deixe como está"; a string vazia é que limpa.
  it('clears a species with the empty string', () => {
    const plan = planImport([raw('Marandu', { species: null })], local, SPECIES);
    expect(plan.entries[0].changes).toEqual([{ field: 'species', from: 'Urochloa brizantha', to: null }]);
    expect(plan.entries[0].patch).toEqual({ species: '' });
  });

  it('flags a new name that differs from an existing one only by accents, apart from the rest', () => {
    const plan = planImport([raw('Aruanã')], local, SPECIES);
    expect(plan.entries[0].create).not.toBeNull();
    expect(plan.entries[0].nearMiss).toBe('Aruana');
  });

  it('lists an unknown species, a missing name and bad details as invalid and skips them', () => {
    const plan = planImport([
      raw('Mombaça', { species: 'Panicum fantasma' }),
      raw(undefined, { label: '#2' }),
      raw('Marandu', { details: { drought_tolerance: 9 } }),
      raw('Zuri', { is_brs: 'sim' }),
    ], local, SPECIES);
    expect(plan.entries).toEqual([]);
    expect(plan.invalid).toEqual([
      { name: 'Mombaça', issue: { code: 'unknownSpecies', value: 'Panicum fantasma' } },
      { name: '#2', issue: { code: 'noName' } },
      { name: 'Marandu', issue: { code: 'invalidValue', field: 'drought_tolerance' } },
      { name: 'Zuri', issue: { code: 'invalidValue', field: 'is_brs' } },
    ]);
  });

  it('applies the details form checks and skips the entry', () => {
    const plan = planImport([
      raw('Marandu', { details: { dm_yield_t_ha_year: { lower: '30', upper: '3' } } }),
      raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { sources: [{ type: 'other', url: 'pastocerto.com' }] } }),
    ], local, SPECIES);
    expect(plan.entries).toEqual([]);
    expect(plan.invalid).toEqual([
      { name: 'Marandu', issue: { code: 'rangeInvertedError', field: 'dm_yield_t_ha_year' } },
      { name: 'Zuri', issue: { code: 'invalidSourceUrlError', field: 'sources' } },
    ]);
  });

  it('reports a bad source entry against the sources field', () => {
    const plan = planImport([
      raw('Marandu', { details: { sources: [{ type: 'wikipedia' }] } }),
      raw('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { sources: [{ type: 'other', title: 'é'.repeat(201) }] } }),
    ], local, SPECIES);
    expect(plan.entries).toEqual([]);
    expect(plan.invalid).toEqual([
      { name: 'Marandu', issue: { code: 'invalidValue', field: 'sources' } },
      { name: 'Zuri', issue: { code: 'sourceTitleTooLongError', field: 'sources' } },
    ]);
  });

  it('skips a name the file repeats, and one that is ambiguous here', () => {
    const plan = planImport([raw('Mombaça'), raw('mombaça'), raw('ARUANA')], [
      ...local, withDetails('aruana', null),
    ], SPECIES);
    expect(plan.entries.map((e) => e.name)).toEqual(['Mombaça']);
    expect(plan.invalid).toEqual([
      { name: 'mombaça', issue: { code: 'duplicate' } },
      { name: 'ARUANA', issue: { code: 'ambiguous' } },
    ]);
  });

  it('prefers the exact name when two cultivars differ only by case', () => {
    const plan = planImport([raw('Aruana', { is_brs: true })], [withDetails('aruana', null), withDetails('Aruana', null)], SPECIES);
    expect(plan.entries[0].existing?.name).toBe('Aruana');
  });
});

describe('pickEntryForCultivar', () => {
  const entries = [raw('Marandu'), raw('Zuri')];

  it('takes the entry with this cultivar name, however it is written', () => {
    expect(pickEntryForCultivar(entries, ' zuri ')).toEqual({ entry: entries[1], sameName: true });
  });

  it('takes the only entry of another name and says it came from elsewhere', () => {
    expect(pickEntryForCultivar([entries[0]], 'Zuri')).toEqual({ entry: entries[0], sameName: false });
  });

  it('refuses several entries when none is this cultivar', () => {
    expect(pickEntryForCultivar(entries, 'Mombaça')).toEqual({ error: 'noMatch' });
  });

  it('refuses a file with no entries', () => {
    expect(pickEntryForCultivar([], 'Zuri')).toEqual({ error: 'empty' });
  });
});

describe('applyFileDetails', () => {
  const base = detailsToForm(null, '2026-10-20');

  it('sets what the file changes, marks it and leaves absent fields as they are', () => {
    const current = { ...base, cold_tolerance: 2, crude_protein_pct: { lower: '9', upper: '12' } };
    const { form, filled } = applyFileDetails(current, {
      drought_tolerance: 5,
      dm_yield_t_ha_year: { lower: '8', upper: '20' },
      uses: ['pastejo'],
    });
    expect(form.drought_tolerance).toBe(5);
    expect(form.dm_yield_t_ha_year).toEqual({ lower: '8', upper: '20' });
    expect(form.uses).toEqual(['pastejo']);
    expect(form.cold_tolerance).toBe(2);
    expect(form.crude_protein_pct).toEqual({ lower: '9', upper: '12' });
    expect([...filled].sort()).toEqual(['dm_yield_t_ha_year', 'drought_tolerance', 'uses']);
  });

  it('lets a null in the file clear a value, and does not mark what is already equal', () => {
    const current = { ...base, cold_tolerance: 2, dm_yield_t_ha_year: { lower: '8', upper: '20' } };
    const { form, filled } = applyFileDetails(current, {
      cold_tolerance: null,
      dm_yield_t_ha_year: { lower: '8', upper: '20' },
      shade_tolerance: null,
    });
    expect(form.cold_tolerance).toBeNull();
    expect([...filled]).toEqual(['cold_tolerance']);
  });

  it('turns a null range into the empty pair the form keeps', () => {
    const current = { ...base, sowing_depth_cm: { lower: '1', upper: '2' } };
    const { form } = applyFileDetails(current, { sowing_depth_cm: null });
    expect(form.sowing_depth_cm).toEqual({ lower: null, upper: null });
  });
});
