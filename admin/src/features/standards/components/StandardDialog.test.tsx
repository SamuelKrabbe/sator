import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { StandardWithBrand } from '@/features/standards';
import { ApiError } from '@/lib/api';
import { Provider } from '@/components/ui/provider';
import { Toaster } from '@/components/ui/toaster';
import { toaster } from '@/components/ui';
import { LanguageProvider } from '@/i18n';
import { StandardDialog } from './StandardDialog';

const { getAllStandardsMock, createStandardMock } = vi.hoisted(() => ({
    getAllStandardsMock: vi.fn(),
    createStandardMock: vi.fn(),
}));

vi.mock('@/features/standards/api', () => ({
    getStandards: vi.fn(),
    getAllStandards: getAllStandardsMock,
    createStandard: createStandardMock,
    updateStandard: vi.fn(),
    deleteStandard: vi.fn(),
    getPmsValues: vi.fn(),
    setPmsValue: vi.fn(),
    clearPmsValue: vi.fn(),
}));

function crossBrandStandard(overrides: Partial<StandardWithBrand> = {}): StandardWithBrand {
    return {
        id: 'standard-2',
        brand_id: 'brand-2',
        name: 'Padrão B',
        brand_name: 'Brand B',
        ...overrides,
    };
}

function renderDialog(onCreated = vi.fn()) {
    return render(
        <Provider>
            <Toaster />
            <LanguageProvider>
                <StandardDialog open brandId="brand-1" onClose={() => {}} onCreated={onCreated} />
            </LanguageProvider>
        </Provider>,
    );
}

function nameInput(): HTMLInputElement {
    return Array.from(document.querySelectorAll('input')).find(
        (el) => el.type !== 'radio',
    ) as HTMLInputElement;
}

beforeEach(() => {
    vi.clearAllMocks();
    getAllStandardsMock.mockResolvedValue([crossBrandStandard()]);
});

describe('StandardDialog source picker', () => {
    it('only shows the cross-brand source picker for copy/share modes, not empty', async () => {
        renderDialog();

        expect(screen.queryByRole('combobox')).not.toBeInTheDocument();

        const radios = screen.getAllByRole('radio', { hidden: true });
        fireEvent.click(radios[1]); // "copy"

        await waitFor(() => expect(screen.getByRole('combobox')).toBeInTheDocument());

        fireEvent.click(radios[0]); // de volta a "empty"
        await waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument());

        fireEvent.click(radios[2]); // "share"
        await waitFor(() => expect(screen.getByRole('combobox')).toBeInTheDocument());
    });
});

describe('StandardDialog radio', () => {
    it('marks the chosen source with a dot inside its ring', async () => {
        renderDialog();

        const radios = screen.getAllByRole('radio', { hidden: true });
        fireEvent.click(radios[1]);

        // ItemControl sozinho não renderiza o ponto, então um rádio marcado era só preenchimento.
        await waitFor(() => expect(document.querySelectorAll('[data-checked] .dot')).toHaveLength(1));
    });
});

describe('StandardDialog duplicate name handling', () => {
    it('shows the field-level duplicateName error instead of a generic toast on a 409', async () => {
        createStandardMock.mockRejectedValue(new ApiError('conflict', 409));
        renderDialog();

        const nameField = nameInput();
        fireEvent.change(nameField, { target: { value: 'Padrão A' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add standard' }));

        expect(
            await screen.findByText('This brand already has a standard with this name.'),
        ).toBeInTheDocument();
        expect(screen.queryByText('Error adding standard')).not.toBeInTheDocument();
    });
});

describe('StandardDialog success feedback', () => {
    it('toasts that the standard was added and hands it to the caller', async () => {
        const create = vi.spyOn(toaster, 'create').mockImplementation(() => '');
        const created = { id: 'standard-9', brand_id: 'brand-1', name: 'Padrão A', shared_with: [], created_at: '', updated_at: '' };
        createStandardMock.mockResolvedValue(created);
        const onCreated = vi.fn();
        renderDialog(onCreated);

        fireEvent.change(nameInput(), { target: { value: 'Padrão A' } });
        fireEvent.click(screen.getByRole('button', { name: 'Add standard' }));

        await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Standard added', type: 'success' }));
        create.mockRestore();
    });
});
