import { useState } from "react";
import { MdDeleteOutline, MdEdit } from "react-icons/md";
import { type CardAction, ConfirmDialog, LogoPreviewDialog } from "@/components/common";
import { toaster } from "@/components/ui";
import { type Brand } from "@/features/partners/types";
import { usePartners } from "@/features/partners/context";
import { BrandFormDialog, type BrandSubmitData } from "./BrandFormDialog";
import { type LogoPlate } from "@/utils/logoPlate";
import { useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";

/** Um conjunto de handlers para a lista e a página de marca, como usePartnerActions para parceiros.
    `defaultPartnerId` preenche o formulário de adicionar na aba de um parceiro. */
export function useBrandActions({ defaultPartnerId, onDeleted }: {
    defaultPartnerId?: string;
    onDeleted?: (brand: Brand) => void;
} = {}) {
    const { t } = useLanguage();
    const { partners, allBrands, allCodes, createBrand, updateBrand, removeBrand, refetchBrands: refetch, getDefaultBrsBrandInfo } = usePartners();
    const [formOpen, setFormOpen] = useState(false);
    const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
    const [previewBrandId, setPreviewBrandId] = useState<string | null>(null);
    const [deletingBrand, setDeletingBrand] = useState<Brand | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // codes_count também conta códigos de revendas; só os do próprio dono vão com a marca.
    const ownerCodes = deletingBrand
        ? allCodes.filter((c) => c.brand_id === deletingBrand.id && c.partner_id === deletingBrand.partner_id).length
        : 0;

    // Derivado, não guardado: uma placa salva precisa repintar a prévia aberta, e uma cópia
    // capturada seguiria mostrando a antiga.
    const previewBrand = allBrands.find((b) => b.id === previewBrandId) ?? null;

    const handlePlateChange = async (plate: LogoPlate) => {
        if (!previewBrand) return;
        try {
            await updateBrand(previewBrand.id, { logo_plate: plate });
            refetch();
        } catch {
            toaster.create({
                title: t('partnersBrandsDialog.updateErrorToast'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        }
    };

    const handleFormSubmit = async (data: BrandSubmitData) => {
        try {
            if (editingBrand) {
                await updateBrand(editingBrand.id, data);
                toaster.create({
                    title: t('partnersBrandsDialog.updatedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } else {
                if (!data.logo) {
                    throw new Error(t('partnersBrandsDialog.logoRequiredError'));
                }
                await createBrand(data.partner_id, { ...data, logo: data.logo });
                toaster.create({
                    title: t('partnersBrandsDialog.addedToast'),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }
            refetch();
        } catch (err) {
            toaster.create({
                title: editingBrand
                    ? t('partnersBrandsDialog.updateErrorToast')
                    : t('partnersBrandsDialog.addErrorToast'),
                description: t('partnersBrandsDialog.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deletingBrand) return;
        const brand = deletingBrand;
        setIsDeleting(true);
        try {
            await removeBrand(brand.id);
            setDeletingBrand(null);
            toaster.create({
                title: t('partnersBrandsDialog.removedToast'),
                type: "success",
                duration: 3000,
                closable: true,
            });
            onDeleted?.(brand);
        } catch (err) {
            setDeletingBrand(null);
            toaster.create({
                title: t('partnersBrandsDialog.removeErrorToast'),
                description: err instanceof ApiError && err.code === 'brand_resold'
                    ? t('brands.resoldError')
                    : undefined,
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsDeleting(false);
        }
    };

    const openAdd = () => { setEditingBrand(null); setFormOpen(true); };
    const openEdit = (brand: Brand) => { setEditingBrand(brand); setFormOpen(true); };
    const openPreview = (brand: Brand) => setPreviewBrandId(brand.id);

    const menuActions = (brand: Brand, { withEdit = true } = {}): CardAction[] => [
        ...(withEdit ? [{
            key: 'edit',
            label: t('partnersBrandsDialog.editAria'),
            icon: <MdEdit />,
            onSelect: () => openEdit(brand),
        }] : []),
        {
            key: 'delete',
            label: t('partnersBrandsDialog.deleteAria'),
            icon: <MdDeleteOutline />,
            destructive: true,
            onSelect: () => setDeletingBrand(brand),
        },
    ];

    const dialogs = (
        <>
            <BrandFormDialog
                open={formOpen}
                brand={editingBrand}
                partners={partners}
                defaultPartnerId={defaultPartnerId}
                onClose={() => setFormOpen(false)}
                onChange={refetch}
                onSubmit={handleFormSubmit}
                onGetDefaultBrsBrandInfo={getDefaultBrsBrandInfo}
            />
            <LogoPreviewDialog
                open={!!previewBrand}
                name={previewBrand?.name ?? ''}
                imageId={previewBrand?.logo_image_id}
                plate={previewBrand?.logo_plate ?? 'light'}
                onClose={() => setPreviewBrandId(null)}
                onPlateChange={handlePlateChange}
            />
            <ConfirmDialog
                open={!!deletingBrand}
                title={t('partnersBrandsDialog.deleteDialogTitle', { name: deletingBrand?.name ?? '' })}
                description={t('brands.deleteDialogBody', { count: ownerCodes })}
                confirmLabel={t('partners.confirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingBrand(null)}
            />
        </>
    );

    return { openAdd, openEdit, openPreview, menuActions, dialogs };
}
