import { describe, it, expect, vi } from 'vitest';
import type { CultivarResponse, SpeciesOption } from '@/features/cultivars';
import { CultivarDialog, shouldAutoCheckBrs } from './CultivarDialog';
import { CultivarsContext } from '@/features/cultivars/context';
import { render, screen, within, fireEvent, waitFor, userEvent } from '@/test/utils';

describe('shouldAutoCheckBrs', () => {
  it('detects a BRS prefix', () => {
    expect(shouldAutoCheckBrs('BRS Quenia', false)).toBe(true);
  });

  it('is case insensitive', () => {
    expect(shouldAutoCheckBrs('brs quenia', false)).toBe(true);
  });

  it('ignores BRS elsewhere in the name', () => {
    expect(shouldAutoCheckBrs('Capim BRS', false)).toBe(false);
  });

  it('stops overriding once the admin has touched the checkbox', () => {
    expect(shouldAutoCheckBrs('BRS Quenia', true)).toBe(false);
  });
});

function cultivar(overrides: Partial<CultivarResponse> = {}): CultivarResponse {
  return {
    id: 'cult-1',
    name: 'Xaraes',
    created_by: 'user-1',
    updated_by: 'user-1',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    is_brs: false,
    species: null,
    species_genus: null,
    species_label: null,
    ...overrides,
  };
}

function renderDialog(editCultivar: CultivarResponse | null) {
  render(
    <CultivarDialog open onClose={() => {}} onSubmit={vi.fn()} cultivar={editCultivar} />
  );
}

const SPECIES_FIXTURE: SpeciesOption[] = [
  { value: 'Urochloa brizantha', genus: 'Brachiaria', label: 'Brachiaria brizantha' },
  { value: 'Megathyrsus maximus', genus: 'Panicum', label: 'Panicum maximum' },
];

// A lista de espécies vem do contexto, então exercitar o select precisa de provider; o
// renderDialog acima não tem um de propósito e vê a lista vazia.
function renderDialogWithSpecies(editCultivar: CultivarResponse | null, onSubmit: (data: { name: string; is_brs: boolean; species?: string }) => Promise<void>) {
  render(
    <CultivarsContext.Provider
      value={{
        cultivars: [], cultivarsCount: 0, species: SPECIES_FIXTURE, details: null,
        cultivarId: null, setCultivarId: () => {}, isLoading: false, isDetailsLoading: false,
        error: null, refetch: async () => {}, create: async () => {}, update: async () => {},
        remove: async () => {}, saveDetails: async () => {}, removeDetails: async () => {},
      }}
    >
      <CultivarDialog open onClose={() => {}} onSubmit={onSubmit} cultivar={editCultivar} />
    </CultivarsContext.Provider>,
  );
}

// A dica de BRS é um popover com role="dialog" também, e os dois fazem portal para o body.
async function findFormDialog(): Promise<HTMLElement> {
  const all = await screen.findAllByRole('dialog', { hidden: true });
  const dialog = all.find((el) => el.dataset.scope === 'dialog');
  if (!dialog) throw new Error('form dialog not rendered');
  return dialog;
}

const AUTO_DETECTED_HINT = 'Marcado automaticamente porque o nome começa com "BRS". Você pode desmarcar.';

describe('CultivarDialog auto-detect hint', () => {
  it('hides the hint for a manually-flagged cultivar whose name does not start with BRS', async () => {
    renderDialog(cultivar({ name: 'Capim BRS', is_brs: true }));

    const dialog = await findFormDialog();
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });
    expect(checkbox).toBeChecked();
    expect(within(dialog).queryByText(AUTO_DETECTED_HINT)).not.toBeInTheDocument();
  });

  it('shows the hint for an untouched cultivar whose name currently matches the BRS prefix', async () => {
    renderDialog(cultivar({ name: 'BRS Quenia', is_brs: true }));

    const dialog = await findFormDialog();
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });
    expect(checkbox).toBeChecked();
    expect(within(dialog).getByText(AUTO_DETECTED_HINT)).toBeInTheDocument();
  });
});

describe('CultivarDialog live auto-toggle while typing', () => {
  it('auto-checks the box once the name gains a BRS prefix, and auto-unchecks it once removed', async () => {
    renderDialog(null);

    const dialog = await findFormDialog();
    const nameInput = within(dialog).getByPlaceholderText('Nome da cultivar');
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });

    expect(checkbox).not.toBeChecked();

    fireEvent.change(nameInput, { target: { value: 'BRS Quenia' } });
    expect(checkbox).toBeChecked();

    fireEvent.change(nameInput, { target: { value: 'Quenia' } });
    expect(checkbox).not.toBeChecked();

    fireEvent.change(nameInput, { target: { value: 'BRS Quenia' } });
    expect(checkbox).toBeChecked();
  });

  it('keeps a stored BRS flag when an edit renames the cultivar to a non-BRS name', async () => {
    renderDialog(cultivar({ name: 'Xaraes', is_brs: true }));

    const dialog = await findFormDialog();
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });
    expect(checkbox).toBeChecked();

    fireEvent.change(within(dialog).getByPlaceholderText('Nome da cultivar'), { target: { value: 'Xaraes 2' } });
    expect(checkbox).toBeChecked();
  });

  it('stops auto-toggling once the admin manually touches the checkbox', async () => {
    renderDialog(null);

    const dialog = await findFormDialog();
    const nameInput = within(dialog).getByPlaceholderText('Nome da cultivar');
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });

    fireEvent.change(nameInput, { target: { value: 'BRS Quenia' } });
    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();

    fireEvent.change(nameInput, { target: { value: 'BRS Quenia 2' } });
    expect(checkbox).not.toBeChecked();
  });
});

describe('CultivarDialog species combobox', () => {
  // O zag ressincroniza o input num callback de frame, então teclas dentro de um frame se perdem no jsdom.
  const setupUser = () => userEvent.setup({ delay: 20 });

  it('omits species from the payload when the field is never touched', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderDialogWithSpecies(null, onSubmit);

    const dialog = await findFormDialog();
    fireEvent.change(within(dialog).getByPlaceholderText('Nome da cultivar'), { target: { value: 'Marandu' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'Marandu', is_brs: false }));
  });

  it('submits the selected binomial once the admin picks a species', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderDialogWithSpecies(null, onSubmit);

    const testUser = setupUser();
    const dialog = await findFormDialog();
    fireEvent.change(within(dialog).getByPlaceholderText('Nome da cultivar'), { target: { value: 'Marandu' } });
    // O listbox faz portal para o body e é rotulado pelo nome de exibição, enquanto o payload leva
    // o binômio que a API grava.
    await testUser.click(within(dialog).getByRole('combobox', { name: 'Espécie (opcional)' }));
    const listbox = await screen.findByRole('listbox', { hidden: true });
    await testUser.click(within(listbox).getByRole('option', { name: 'Brachiaria brizantha', hidden: true }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      name: 'Marandu', is_brs: false, species: 'Urochloa brizantha',
    }));
  });

  it('filters the species by typed text and submits the one picked from the result', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderDialogWithSpecies(null, onSubmit);

    const testUser = setupUser();
    const dialog = await findFormDialog();
    fireEvent.change(within(dialog).getByPlaceholderText('Nome da cultivar'), { target: { value: 'Mombaça' } });
    await testUser.type(within(dialog).getByRole('combobox', { name: 'Espécie (opcional)' }), 'panic');
    const listbox = await screen.findByRole('listbox', { hidden: true });
    expect(within(listbox).queryByRole('option', { name: 'Brachiaria brizantha', hidden: true })).not.toBeInTheDocument();
    await testUser.click(within(listbox).getByRole('option', { name: 'Panicum maximum', hidden: true }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      name: 'Mombaça', is_brs: false, species: 'Megathyrsus maximus',
    }));
  });

  it('preselects the stored species when editing', async () => {
    renderDialogWithSpecies(
      cultivar({ species: 'Urochloa brizantha', species_genus: 'Brachiaria', species_label: 'Brachiaria brizantha' }),
      vi.fn(),
    );

    const dialog = await findFormDialog();
    await waitFor(() => expect(within(dialog).getByRole('combobox', { name: 'Espécie (opcional)' })).toHaveValue('Brachiaria brizantha'));
  });

  it('submits an empty string to clear a species the admin explicitly un-selects', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const editing = cultivar({ species: 'Urochloa brizantha', species_genus: 'Brachiaria', species_label: 'Brachiaria brizantha' });
    renderDialogWithSpecies(editing, onSubmit);

    const testUser = setupUser();
    const dialog = await findFormDialog();
    const select = within(dialog).getByRole('combobox', { name: 'Espécie (opcional)' });
    await waitFor(() => expect(select).toHaveValue('Brachiaria brizantha'));

    await testUser.click(select);
    const listbox = await screen.findByRole('listbox', { hidden: true });
    await testUser.click(within(listbox).getByRole('option', { name: '— Selecionar —', hidden: true }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      name: 'Xaraes', is_brs: false, species: '',
    }));
    expect(select).toHaveValue('');
  });
});
