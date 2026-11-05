import type { DictKey } from "@/i18n";

const KEYS: Record<string, DictKey> = {
    mobile: "deviceType.mobile",
    tablet: "deviceType.tablet",
    desktop: "deviceType.desktop",
    unknown: "deviceType.unknown",
};

/** A API envia valores crus, e "unknown" é um deles, então um fallback por truthiness nunca chega
    ao rótulo de desconhecido. Vazio fica vazio: nada foi gravado. */
export function deviceTypeLabel(raw: string | null | undefined, t: (key: DictKey) => string): string {
    const value = raw?.trim().toLowerCase();
    if (!value) return "";
    return t(KEYS[value] ?? "deviceType.unknown");
}
