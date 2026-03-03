import { type ReactNode } from "react";
import { FiEdit, FiTrash2, FiPlus } from "react-icons/fi";

type ActivityMeta = {
    icon: ReactNode;
    iconColor: string;
    label: string;
};

export function getActivityMeta(
    type: string,
    payload?: Record<string, unknown>,
    cultivars?: { id: string; name: string }[]
): ActivityMeta {

    // Resolve action from event type
    const action =
        type.endsWith("_created")
            ? "created"
            : type.endsWith("_updated")
                ? "updated"
                : type.endsWith("_deleted")
                    ? "deleted"
                    : undefined;

    // Action metadata (icons + semantic colors)
    const actionMeta = {
        created: {
            icon: <FiPlus />,
            label: "criado",
            iconColor: "pasture",
        },
        updated: {
            icon: <FiEdit />,
            label: "atualizado",
            iconColor: "warning",
        },
        deleted: {
            icon: <FiTrash2 />,
            label: "deletado",
            iconColor: "danger",
        },
    } as const;

    const meta = action ? actionMeta[action] : undefined;

    const icon = meta?.icon ?? <FiEdit />;
    const iconColor = meta?.iconColor ?? "muted";
    const actionLabel = meta?.label ?? null;

    // Resolve entity name
    const entityRaw = type
        .replace(/_(created|updated|deleted)$/, "")
        .replace(/_/g, " ");

    const entityLabels: Record<string, string> = {
        cultivar: "Cultivar",
        "cultivar details": "Detalhes do cultivar",
        user: "Usuário",
        partner: "Parceiro",
    };

    const entity = entityLabels[entityRaw] ?? entityRaw;

    // Optional entity instance name (cultivar lookup)
    let entityName = "";

    const cultivarId =
        typeof payload?.cultivar_id === "string"
            ? payload.cultivar_id
            : undefined;

    if (entityRaw === "cultivar details" && cultivarId && cultivars?.length) {
        const cultivar = cultivars.find(c => c.id === cultivarId);
        if (cultivar) {
            entityName = ` ${cultivar.name}`;
        }
    }

    // Final label
    const label = actionLabel
        ? `${entity}${entityName} ${actionLabel}`
        : type;

    return {
        icon,
        iconColor,
        label,
    };
}

export function getEventName(
    payload?: Record<string, unknown>,
    cultivars?: { id: string; name: string }[]
): string {
    if (!payload) return "—";

    const cultivarId =
        typeof payload.cultivar_id === "string"
            ? payload.cultivar_id
            : undefined;

    if (cultivarId && cultivars?.length) {
        const cultivar = cultivars.find(c => c.id === cultivarId);
        if (cultivar) return cultivar.name;
    }

    if (typeof payload.name === "string") {
        return payload.name;
    }

    if (typeof payload.email === "string") {
        return payload.email;
    }

    return "—";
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
