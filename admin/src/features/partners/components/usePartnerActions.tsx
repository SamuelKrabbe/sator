import { useState } from "react";
import { MdDeleteOutline, MdEdit, MdPowerOff, MdPowerSettingsNew } from "react-icons/md";
import { type CardAction, ConfirmDialog } from "@/components/common";
import { toaster } from "@/components/ui";
import { type PartnerResponse } from "@/features/partners/types";
import { usePartners } from "@/features/partners/context";
import { type PartnerSubmitData } from "./PartnerDialog";
import { PartnerDialog } from "./PartnerDialog";
import { useLanguage } from "@/i18n";
import { ApiError } from "@/lib/api";

/** Um conjunto de handlers para a lista e a página do parceiro, para o ⋮ da linha e as ações da
    página não divergirem no que enviam ou em como falham. */
export function usePartnerActions({ onDeleted }: { onDeleted?: (partner: PartnerResponse) => void } = {}) {
    const { t } = useLanguage();
    const { create, update, remove, refetch } = usePartners();
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingPartner, setEditingPartner] = useState<PartnerResponse | null>(null);
    const [deletingPartner, setDeletingPartner] = useState<PartnerResponse | null>(null);
    const [deactivatingPartner, setDeactivatingPartner] = useState<PartnerResponse | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    // Por id, não um boolean só: o valor otimista precisa sobreviver ao patch de estado do próprio
    // provider chegando no meio.
    const [optimisticActive, setOptimisticActive] = useState<Record<string, boolean>>({});

    const isActive = (partner: PartnerResponse) => optimisticActive[partner.id] ?? partner.is_active;

    const handleSubmit = async (data: PartnerSubmitData) => {
        const payload = {
            ...data,
            website_url: data.website_url || undefined,
            description: data.description || undefined,
        };
        try {
            if (editingPartner) {
                // Um campo esvaziado precisa chegar à API como "", que o limpa; omitido mantém o valor antigo.
                await update(editingPartner.id, data);
                toaster.create({
                    title: t('partners.updatedToast'),
                    description: t('partners.updatedDescription', { name: data.name }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            } else {
                if (!payload.logo) {
                    throw new Error(t('partners.logoRequiredError'));
                }
                await create({ ...payload, logo: payload.logo });
                toaster.create({
                    title: t('partners.addedToast'),
                    description: t('partners.addedDescription', { name: data.name }),
                    type: "success",
                    duration: 3000,
                    closable: true,
                });
            }
            refetch();
        } catch (err) {
            toaster.create({
                title: editingPartner ? t('partners.updateErrorToast') : t('partners.addErrorToast'),
                description: err instanceof ApiError && err.code === 'slug_unavailable'
                    ? t('partners.slugInUseError')
                    : t('partners.saveErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
            throw err;
        }
    };

    const toggleActive = async (partner: PartnerResponse) => {
        if (togglingId) return;
        const next = !partner.is_active;
        setTogglingId(partner.id);
        setOptimisticActive((prev) => ({ ...prev, [partner.id]: next }));
        try {
            await update(partner.id, { is_active: next });
            toaster.create({
                title: next ? t('partners.activatedToast') : t('partners.deactivatedToast'),
                description: next
                    ? t('partners.activatedDescription', { name: partner.name })
                    : t('partners.deactivatedDescription', { name: partner.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            toaster.create({
                title: t('partners.statusUpdateErrorToast'),
                description: t('partners.statusUpdateErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            // O provider já corrigiu a linha no sucesso; um override mantido esconderia mudanças posteriores do servidor.
            setOptimisticActive((prev) => {
                const rest = { ...prev };
                delete rest[partner.id];
                return rest;
            });
            setTogglingId(null);
        }
    };

    const handleDeactivateConfirm = () => {
        if (!deactivatingPartner) return;
        const partner = deactivatingPartner;
        setDeactivatingPartner(null);
        void toggleActive(partner);
    };

    const handleDeleteConfirm = async () => {
        if (!deletingPartner) return;
        const partner = deletingPartner;
        setIsDeleting(true);
        try {
            await remove(partner.id);
            setDeletingPartner(null);
            toaster.create({
                title: t('partners.removedToast'),
                description: t('partners.removedDescription', { name: partner.name }),
                type: "success",
                duration: 3000,
                closable: true,
            });
            onDeleted?.(partner);
        } catch (err) {
            setDeletingPartner(null);
            toaster.create({
                title: t('partners.removeErrorToast'),
                description: err instanceof ApiError && err.code === 'brand_resold'
                    ? t('partners.resoldError')
                    : err instanceof ApiError && err.code === 'partner_in_footer'
                        ? t('partners.inFooterError')
                        : t('partners.removeErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setIsDeleting(false);
        }
    };

    const openAdd = () => { setEditingPartner(null); setDialogOpen(true); };
    const openEdit = (partner: PartnerResponse) => { setEditingPartner(partner); setDialogOpen(true); };

    const menuActions = (partner: PartnerResponse, { withEdit = true } = {}): CardAction[] => {
        const active = isActive(partner);
        return [
            ...(withEdit ? [{
                key: 'edit',
                label: t('partners.editAria'),
                icon: <MdEdit />,
                disabled: togglingId === partner.id,
                onSelect: () => openEdit(partner),
            }] : []),
            {
                key: 'toggle',
                label: active ? t('partners.deactivateAria') : t('partners.activateAria'),
                icon: active ? <MdPowerOff /> : <MdPowerSettingsNew />,
                disabled: togglingId !== null,
                // Desativar desconecta todo vendedor do parceiro; ativar não desfaz nada, então fica num toque.
                onSelect: () => (active ? setDeactivatingPartner(partner) : toggleActive(partner)),
            },
            {
                key: 'delete',
                label: t('partners.deleteAria'),
                icon: <MdDeleteOutline />,
                destructive: true,
                disabled: togglingId === partner.id,
                onSelect: () => setDeletingPartner(partner),
            },
        ];
    };

    const dialogs = (
        <>
            <ConfirmDialog
                open={!!deactivatingPartner}
                tone="warning"
                title={t('partners.deactivateDialogTitle', { name: deactivatingPartner?.name ?? '' })}
                description={t('partners.deactivateDialogBody')}
                confirmLabel={t('partners.deactivateConfirmButton')}
                onConfirm={handleDeactivateConfirm}
                onClose={() => setDeactivatingPartner(null)}
            />
            <ConfirmDialog
                open={!!deletingPartner}
                title={t('partners.deleteDialogTitle', { name: deletingPartner?.name ?? '' })}
                description={t('partners.deleteDialogBody')}
                confirmLabel={t('partners.confirmButton')}
                isLoading={isDeleting}
                onConfirm={handleDeleteConfirm}
                onClose={() => setDeletingPartner(null)}
            />
            <PartnerDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                onSubmit={handleSubmit}
                partner={editingPartner}
            />
        </>
    );

    return { isActive, openAdd, openEdit, menuActions, dialogs };
}
