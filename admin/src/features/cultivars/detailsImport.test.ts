import { describe, expect, it, vi } from 'vitest';
import { runImport, type ImportDeps } from './detailsImport';
import { planImport, toDetailsRequest, type CultivarResponse, type CultivarWithDetailsResponse, type PlannedEntry } from '@/features/cultivars';

const details = toDetailsRequest({ drought_tolerance: 4, sources: [{ type: 'embrapa', title: null, url: null, checked_on: null }] });

function cultivar(name: string, extra: Partial<CultivarResponse> = {}): CultivarResponse {
  return {
    id: `id-${name}`, name, created_by: 'u', updated_by: 'u', created_at: '', updated_at: '',
    is_brs: false, species: null, species_genus: null, species_label: null, ...extra,
  };
}

function entry(over: Partial<PlannedEntry>): PlannedEntry {
  return {
    key: 'k', name: 'Zuri', existing: null, create: null, patch: null, changes: [],
    details: null, detailsAction: null, nearMiss: null, ...over,
  };
}

function deps(over: Partial<ImportDeps> = {}) {
  const calls: string[] = [];
  const all: ImportDeps = {
    createCultivar: vi.fn(async (data) => { calls.push(`create:${data.name}`); return cultivar(data.name); }),
    updateCultivar: vi.fn(async (id) => { calls.push(`update:${id}`); }),
    saveDetails: vi.fn(async (id, _dto, has) => { calls.push(`${has ? 'patch' : 'post'}-details:${id}`); }),
    ...over,
  };
  return { all, calls };
}

describe('runImport', () => {
  it('creates the cultivar, then its details with the id the API gave', async () => {
    const { all, calls } = deps();
    const out = await runImport([entry({
      name: 'Mombaça', create: { name: 'Mombaça', is_brs: true, species: 'Megathyrsus maximus' },
      details, detailsAction: 'create',
    })], all);

    expect(calls).toEqual(['create:Mombaça', 'post-details:id-Mombaça']);
    expect(all.createCultivar).toHaveBeenCalledWith({ name: 'Mombaça', is_brs: true, species: 'Megathyrsus maximus' });
    expect(out).toEqual({ saved: ['Mombaça'], failed: [] });
  });

  it('patches only the changed identity fields, then creates or replaces the details', async () => {
    const { all, calls } = deps();
    const marandu = cultivar('Marandu');
    const zuri = cultivar('Zuri');
    await runImport([
      entry({ name: 'Marandu', existing: marandu, patch: { is_brs: true }, details, detailsAction: 'create' }),
      entry({ name: 'Zuri', existing: zuri, details, detailsAction: 'update' }),
    ], all);

    expect(calls).toEqual(['update:id-Marandu', 'post-details:id-Marandu', 'patch-details:id-Zuri']);
    expect(all.updateCultivar).toHaveBeenCalledWith('id-Marandu', { is_brs: true });
  });

  it('writes one at a time, in order', async () => {
    let running = 0;
    let peak = 0;
    const slow = async () => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 1)); running--; };
    const { all } = deps({ saveDetails: slow });
    await runImport(['A', 'B', 'C'].map((name) => entry({ name, existing: cultivar(name), details, detailsAction: 'update' })), all);
    expect(peak).toBe(1);
  });

  it('skips the details of a cultivar it could not create, and carries on with the rest', async () => {
    const boom = new Error('nome indisponível');
    const { all, calls } = deps({
      createCultivar: vi.fn(async (data) => { if (data.name === 'Ruim') throw boom; return cultivar(data.name); }),
    });
    const out = await runImport([
      entry({ name: 'Ruim', create: { name: 'Ruim', is_brs: false, species: null }, details, detailsAction: 'create' }),
      entry({ name: 'Boa', create: { name: 'Boa', is_brs: false, species: null }, details, detailsAction: 'create' }),
    ], all);

    expect(calls).toEqual(['post-details:id-Boa']);
    expect(out.saved).toEqual(['Boa']);
    expect(out.failed).toEqual([{ name: 'Ruim', error: boom }]);
  });

  it('reports a failed details write by name and keeps going', async () => {
    const { all } = deps({
      saveDetails: vi.fn(async (id) => { if (id === 'id-A') throw new Error('range_inverted'); }),
    });
    const out = await runImport(['A', 'B'].map((name) => entry({ name, existing: cultivar(name), details, detailsAction: 'update' })), all);
    expect(out.saved).toEqual(['B']);
    expect(out.failed.map((f) => f.name)).toEqual(['A']);
  });

  it('reports progress after each entry', async () => {
    const { all } = deps();
    const seen: [number, number][] = [];
    await runImport(['A', 'B'].map((name) => entry({ name, existing: cultivar(name), details, detailsAction: 'update' })), all, (d, t) => seen.push([d, t]));
    expect(seen).toEqual([[1, 2], [2, 2]]);
  });

  it('is safe to run twice: the second plan has nothing left to write', async () => {
    const species = ['Megathyrsus maximus'];
    const file = [{
      label: 'Mombaça', name: 'Mombaça', is_brs: true, species: 'Megathyrsus maximus',
      details: { drought_tolerance: 4, sources: [{ type: 'embrapa' }] },
    }];
    const store: CultivarWithDetailsResponse[] = [];
    const memory: ImportDeps = {
      createCultivar: async (data) => {
        const c = cultivar(data.name, { is_brs: data.is_brs, species: data.species ?? null });
        store.push({ ...c, details: null });
        return c;
      },
      updateCultivar: async () => undefined,
      saveDetails: async (id, dto) => {
        const row = store.find((c) => c.id === id)!;
        row.details = { id: `d-${id}`, cultivar_id: id, ...dto, dm_yield_t_ha_year: null };
      },
    };

    const first = planImport(file, store, species);
    expect(first.entries).toHaveLength(1);
    await runImport(first.entries, memory);

    const second = planImport(file, store, species);
    expect(second.entries).toEqual([]);
    expect(second.unchanged).toBe(1);
  });
});
