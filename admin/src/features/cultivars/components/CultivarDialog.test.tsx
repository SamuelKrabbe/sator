import { describe, it, expect, vi } from 'vitest';
import type { CultivarResponse, SpeciesOption } from '@/features/cultivars';
import { CultivarDialog, shouldAutoCheckBrs } from './CultivarDialog';
import { CultivarsContext } from '@/features/cultivars/context';
import { Provider } from '@/components/ui/provider';
import { LanguageProvider } from '@/i18n';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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
  // Scoped to `container` (not `screen`/document.body): the BRS info
  // ToggleTip renders its popover into a Portal, and Chakra's popover
  // content carries role="dialog" just like the actual Dialog.Content —
  // querying the whole document would match both and throw on ambiguity.
  const { container } = render(
    <Provider>
      <LanguageProvider>
        <CultivarDialog open onClose={() => {}} onSubmit={vi.fn()} cultivar={editCultivar} />
      </LanguageProvider>
    </Provider>,
  );
  return container;
}

const SPECIES_FIXTURE: SpeciesOption[] = [
  { value: 'Urochloa brizantha', genus: 'Brachiaria', label: 'Brachiaria brizantha' },
  { value: 'Megathyrsus maximus', genus: 'Panicum', label: 'Panicum maximum' },
];

/**
 * CultivarDialog reads the species list from CultivarsContext (never
 * hardcoded), so exercising the select needs a Provider supplying it —
 * `renderDialog` above deliberately renders with no CultivarsProvider
 * ancestor, which is fine for the BRS-only assertions but leaves
 * `species: []` (the context's default value).
 */
function renderDialogWithSpecies(editCultivar: CultivarResponse | null, onSubmit: (data: { name: string; is_brs: boolean; species?: string }) => Promise<void>) {
  const { container } = render(
    <Provider>
      <LanguageProvider>
        <CultivarsContext.Provider
          value={{
            cultivars: [], cultivarsCount: 0, species: SPECIES_FIXTURE, details: null,
            cultivarId: null, setCultivarId: () => {}, isLoading: false, isDetailsLoading: false,
            error: null, refetch: async () => {}, create: async () => {}, update: async () => {},
            remove: async () => {}, saveDetails: async () => {}, removeDetails: async () => {},
          }}
        >
          <CultivarDialog open onClose={() => {}} onSubmit={onSubmit} cultivar={editCultivar} />
        </CultivarsContext.Provider>
      </LanguageProvider>
    </Provider>,
  );
  return container;
}

const AUTO_DETECTED_HINT = 'Checked automatically because the name starts with "BRS". You can uncheck it.';

describe('CultivarDialog auto-detect hint', () => {
  it('hides the hint for a manually-flagged cultivar whose name does not start with BRS', async () => {
    const container = renderDialog(cultivar({ name: 'Capim BRS', is_brs: true }));

    const dialog = await within(container).findByRole('dialog', { hidden: true });
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });
    expect(checkbox).toBeChecked();
    expect(within(dialog).queryByText(AUTO_DETECTED_HINT)).not.toBeInTheDocument();
  });

  it('shows the hint for an untouched cultivar whose name currently matches the BRS prefix', async () => {
    const container = renderDialog(cultivar({ name: 'BRS Quenia', is_brs: true }));

    const dialog = await within(container).findByRole('dialog', { hidden: true });
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });
    expect(checkbox).toBeChecked();
    expect(within(dialog).getByText(AUTO_DETECTED_HINT)).toBeInTheDocument();
  });
});

describe('CultivarDialog live auto-toggle while typing', () => {
  it('auto-checks the box once the name gains a BRS prefix, and auto-unchecks it once removed', async () => {
    const container = renderDialog(null);

    const dialog = await within(container).findByRole('dialog', { hidden: true });
    const nameInput = within(dialog).getByPlaceholderText('Cultivar name');
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });

    expect(checkbox).not.toBeChecked();

    fireEvent.change(nameInput, { target: { value: 'BRS Quenia' } });
    expect(checkbox).toBeChecked();

    fireEvent.change(nameInput, { target: { value: 'Quenia' } });
    expect(checkbox).not.toBeChecked();

    fireEvent.change(nameInput, { target: { value: 'BRS Quenia' } });
    expect(checkbox).toBeChecked();
  });

  it('stops auto-toggling once the admin manually touches the checkbox', async () => {
    const container = renderDialog(null);

    const dialog = await within(container).findByRole('dialog', { hidden: true });
    const nameInput = within(dialog).getByPlaceholderText('Cultivar name');
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });

    fireEvent.change(nameInput, { target: { value: 'BRS Quenia' } });
    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();

    fireEvent.change(nameInput, { target: { value: 'BRS Quenia 2' } });
    expect(checkbox).not.toBeChecked();
  });
});

describe('CultivarDialog species select', () => {
  it('omits species from the payload when the field is never touched', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const container = renderDialogWithSpecies(null, onSubmit);

    const dialog = await within(container).findByRole('dialog', { hidden: true });
    fireEvent.change(within(dialog).getByPlaceholderText('Cultivar name'), { target: { value: 'Marandu' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'Marandu', is_brs: false }));
  });

  it('submits the selected binomial once the admin picks a species', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const container = renderDialogWithSpecies(null, onSubmit);

    const testUser = userEvent.setup();
    const dialog = await within(container).findByRole('dialog', { hidden: true });
    fireEvent.change(within(dialog).getByPlaceholderText('Cultivar name'), { target: { value: 'Marandu' } });
    // The listbox portals to the body and is labelled by the display label,
    // while the payload carries the binomial the API stores.
    await testUser.click(within(dialog).getByRole('combobox', { name: 'Species' }));
    // Scope to the popup listbox: Select.HiddenSelect keeps a native <option>
    // per item for form submission, so a bare option query matches twice.
    const listbox = await screen.findByRole('listbox', { hidden: true });
    await testUser.click(within(listbox).getByRole('option', { name: 'Brachiaria brizantha', hidden: true }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      name: 'Marandu', is_brs: false, species: 'Urochloa brizantha',
    }));
  });

  it('submits an empty string to clear a species the admin explicitly un-selects', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const editing = cultivar({ species: 'Urochloa brizantha', species_genus: 'Brachiaria', species_label: 'Brachiaria brizantha' });
    const container = renderDialogWithSpecies(editing, onSubmit);

    const testUser = userEvent.setup();
    const dialog = await within(container).findByRole('dialog', { hidden: true });
    const select = within(dialog).getByRole('combobox', { name: 'Species' });
    await waitFor(() => expect(select).toHaveTextContent('Brachiaria brizantha'));

    await testUser.click(select);
    const listbox = await screen.findByRole('listbox', { hidden: true });
    await testUser.click(within(listbox).getByRole('option', { name: '— Select —', hidden: true }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      name: 'Xaraes', is_brs: false, species: '',
    }));
  });
});
