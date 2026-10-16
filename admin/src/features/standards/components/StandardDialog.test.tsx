import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { StandardWithBrand } from '@/features/standards';
import { ApiError } from '@/lib/api';
import { Provider } from '@/components/ui/provider';
import { Toaster } from '@/components/ui/toaster';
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

        expect(document.querySelector('select')).not.toBeInTheDocument();

        const radios = screen.getAllByRole('radio', { hidden: true });
        fireEvent.click(radios[1]); // "copy"

        await waitFor(() => expect(document.querySelector('select')).toBeInTheDocument());

        fireEvent.click(radios[0]); // back to "empty"
        await waitFor(() => expect(document.querySelector('select')).not.toBeInTheDocument());

        fireEvent.click(radios[2]); // "share"
        await waitFor(() => expect(document.querySelector('select')).toBeInTheDocument());
    });
});

describe('StandardDialog radio', () => {
    it('marks the chosen source with a dot inside its ring', async () => {
        renderDialog();

        const radios = screen.getAllByRole('radio', { hidden: true });
        fireEvent.click(radios[1]);

        // ItemControl alone renders no dot, so a checked radio was only a fill.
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
            await screen.findByText('A standard with this name already exists for this brand.'),
        ).toBeInTheDocument();
        expect(screen.queryByText('Error adding standard')).not.toBeInTheDocument();
    });
});
