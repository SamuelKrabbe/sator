import { describe, it, expect, vi } from 'vitest';
import type { CultivarResponse } from '@/features/cultivars';
import { CultivarDialog, shouldAutoCheckBrs } from './CultivarDialog';
import { Provider } from '@/components/ui/provider';
import { LanguageProvider } from '@/i18n';
import { render, screen, within } from '@testing-library/react';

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
    pms_podium: '250',
    pms_golden: '260',
    created_by: 'user-1',
    updated_by: 'user-1',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    is_brs: false,
    ...overrides,
  };
}

function renderDialog(editCultivar: CultivarResponse | null) {
  return render(
    <Provider>
      <LanguageProvider>
        <CultivarDialog open onClose={() => {}} onSubmit={vi.fn()} cultivar={editCultivar} />
      </LanguageProvider>
    </Provider>,
  );
}

const AUTO_DETECTED_HINT = 'Checked automatically because the name starts with "BRS". You can uncheck it.';

describe('CultivarDialog auto-detect hint', () => {
  it('hides the hint for a manually-flagged cultivar whose name does not start with BRS', async () => {
    renderDialog(cultivar({ name: 'Capim BRS', is_brs: true }));

    const dialog = await screen.findByRole('dialog', { hidden: true });
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });
    expect(checkbox).toBeChecked();
    expect(within(dialog).queryByText(AUTO_DETECTED_HINT)).not.toBeInTheDocument();
  });

  it('shows the hint for an untouched cultivar whose name currently matches the BRS prefix', async () => {
    renderDialog(cultivar({ name: 'BRS Quenia', is_brs: true }));

    const dialog = await screen.findByRole('dialog', { hidden: true });
    const checkbox = within(dialog).getByRole('checkbox', { hidden: true });
    expect(checkbox).toBeChecked();
    expect(within(dialog).getByText(AUTO_DETECTED_HINT)).toBeInTheDocument();
  });
});
