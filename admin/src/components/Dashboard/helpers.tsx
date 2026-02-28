import { type ReactNode } from "react";
import { FiEdit, FiTrash2, FiPlus } from "react-icons/fi";

export function getActivityMeta(
    type: string,
    payload?: Record<string, unknown>,
    cultivars?: { id: string; name: string }[]
): { icon: ReactNode; label: string } {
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

    let entityName = "";
    const cultivarId = typeof payload?.cultivar_id === "string" ? payload.cultivar_id : null;
    if (entityRaw === "cultivar details" && cultivarId && cultivars) {
        const cultivar = cultivars.find(c => c.id === cultivarId);
        entityName = cultivar ? ` ${cultivar.name}` : "";
    }

    return {
        icon,
        label: action ? `${entity}${entityName} ${actionLabels[action]}` : type,
    };
}

export function getEventName(
    payload?: Record<string, unknown>,
    cultivars?: { id: string; name: string }[]
): string {
    if (!payload) return "—";
    const cultivarId = typeof payload.cultivar_id === "string" ? payload.cultivar_id : null;
    if (cultivarId && cultivars) {
        return cultivars.find(c => c.id === cultivarId)?.name ?? "—";
    }
    return typeof payload.name === "string" ? payload.name : "—";
}

export function getUserLabel(
    users: { id: string; name?: string | null; email: string }[],
    id: string
): string {
    const u = users.find(u => u.id === id);
    return u?.name ?? u?.email ?? "—";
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

export function formatTime(raw: string) {
    try {
        return new Intl.DateTimeFormat("pt-BR", {
            hour: "2-digit", minute: "2-digit"
        }).format(new Date(raw));
    } catch {
        return raw;
    }
}

/**
 * Groups a list of events (or any objects with `created_at: string`) by
 * a human-readable date label ("Hoje", "Ontem", or the full date).
 */
export function groupByDate<T extends { created_at: string }>(items: T[]): { label: string; items: T[] }[] {
    const map = new Map<string, T[]>();
    const now = new Date();
    const todayKey = now.toDateString();
    const yesterdayKey = new Date(now.getTime() - 86_400_000).toDateString();

    for (const item of items) {
        const d = new Date(item.created_at);
        const key = d.toDateString();
        const label = key === todayKey ? "Hoje"
            : key === yesterdayKey ? "Ontem"
                : new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(d);

        if (!map.has(label)) map.set(label, []);
        map.get(label)!.push(item);
    }

    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
}
