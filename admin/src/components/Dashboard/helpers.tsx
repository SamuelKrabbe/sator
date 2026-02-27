import { type ReactNode } from "react";
import { FiEdit, FiTrash2, FiPlus } from "react-icons/fi";

export function getActivityMeta(type: string): { icon: ReactNode; label: string } {
    const action = type.endsWith("_created") ? "created"
        : type.endsWith("_updated") ? "updated"
            : type.endsWith("_deleted") ? "deleted"
                : null;

    const icon = action === "created" ? <FiPlus />
        : action === "updated" ? <FiEdit />
            : action === "deleted" ? <FiTrash2 />
                : <FiEdit />;

    const entityRaw = type.replace(/_created|_updated|_deleted/, "").replace(/_/g, " ");
    const entityLabels: Record<string, string> = {
        "cultivar": "Cultivar",
        "cultivar details": "Detalhes do cultivar",
        "user": "Usuário",
        "partner": "Parceiro",
    };
    const entity = entityLabels[entityRaw] ?? entityRaw;

    const actionLabels: Record<string, string> = {
        created: "criado",
        updated: "atualizado",
        deleted: "deletado",
    };

    return {
        icon,
        label: action ? `${entity} ${actionLabels[action]}` : type,
    };
}

export function formatDate(raw: string) {
    try {
        return new Intl.DateTimeFormat("pt-BR", {
            day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit"
        }).format(new Date(raw));
    } catch {
        return raw;
    }
}
