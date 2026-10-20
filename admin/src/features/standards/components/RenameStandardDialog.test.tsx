import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { StandardResponse } from '@/features/standards';
import { ApiError } from '@/lib/api';
import { Provider } from '@/components/ui/provider';
import { toaster } from '@/components/ui';
import { LanguageProvider } from '@/i18n';
import { RenameStandardDialog } from './RenameStandardDialog';

const { updateStandardMock } = vi.hoisted(() => ({
    updateStandardMock: vi.fn(),
}));

vi.mock('@/features/standards/api', () => ({
    getStandards: vi.fn(),
    getAllStandards: vi.fn(),
    createStandard: vi.fn(),
    updateStandard: updateStandardMock,
    deleteStandard: vi.fn(),
    getPmsValues: vi.fn(),
    setPmsValue: vi.fn(),
    clearPmsValue: vi.fn(),
}));

function sharedStandard(overrides: Partial<StandardResponse> = {}): StandardResponse {
    return {
        id: 'standard-1',
        brand_id: 'brand-1',
        name: 'Padrão A',
        shared_with: [{ brand_id: 'brand-2', brand_name: 'Other Brand' }],
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    };
}

function renderDialog(standard: StandardResponse, onRenamed = vi.fn()) {
    return render(
        <Provider>
            <LanguageProvider>
                <RenameStandardDialog standard={standard} onClose={() => {}} onRenamed={onRenamed} />
            </LanguageProvider>
        </Provider>,
    );
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('RenameStandardDialog name field', () => {
    it('describes the name input with its duplicate-name error via aria-describedby', async () => {
        const standard = sharedStandard();
        updateStandardMock.mockRejectedValue(new ApiError('conflict', 409));
        renderDialog(standard);

        const nameInput = await screen.findByLabelText('Name');
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        // aria-invalid flips a commit before the error text mounts, so the id has
        // to be read inside the wait rather than after it.
        let describedBy: string | null = null;
        await waitFor(() => {
            expect(nameInput).toHaveAttribute('aria-invalid', 'true');
            describedBy = nameInput.getAttribute('aria-describedby');
            expect(describedBy).toBeTruthy();
        });
        expect(document.getElementById(describedBy!)).toHaveTextContent(
            'This brand already has a standard with this name.',
        );
    });
});

describe('RenameStandardDialog sharing choice', () => {
    it('defaults to keep-sharing and sends only {name} when submitted without touching the choice', async () => {
        const standard = sharedStandard();
        updateStandardMock.mockResolvedValue(standard);
        renderDialog(standard);

        expect(await screen.findByRole('radio', { name: 'Keep sharing' })).toBeChecked();
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        await waitFor(() =>
            expect(updateStandardMock).toHaveBeenCalledWith('standard-1', { name: 'Padrão A' }),
        );
    });

    it('sends {name, detach: true} once "make independent" is chosen', async () => {
        const standard = sharedStandard();
        updateStandardMock.mockResolvedValue(standard);
        renderDialog(standard);

        await userEvent.click(await screen.findByRole('radio', { name: 'Make independent' }));
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        await waitFor(() =>
            expect(updateStandardMock).toHaveBeenCalledWith('standard-1', {
                name: 'Padrão A',
                detach: true,
            }),
        );
    });
});

describe('RenameStandardDialog success feedback', () => {
    it('toasts that the standard was renamed', async () => {
        const create = vi.spyOn(toaster, 'create').mockImplementation(() => '');
        const standard = sharedStandard();
        updateStandardMock.mockResolvedValue(standard);
        const onRenamed = vi.fn();
        renderDialog(standard, onRenamed);

        expect(await screen.findByRole('radio', { name: 'Keep sharing' })).toBeChecked();
        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        await waitFor(() => expect(onRenamed).toHaveBeenCalledWith(standard));
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Standard renamed', type: 'success' }));
        create.mockRestore();
    });
});
