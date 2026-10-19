import type { DictKey } from "@/i18n";

const KEYS: Record<string, DictKey> = {
    mobile: "deviceType.mobile",
    tablet: "deviceType.tablet",
    desktop: "deviceType.desktop",
    unknown: "deviceType.unknown",
};

// The API sends raw values, and "unknown" is one of them, so a plain truthiness
// fallback never reaches the unknown label. Empty stays empty: nothing was stored.
export function deviceTypeLabel(raw: string | null | undefined, t: (key: DictKey) => string): string {
    const value = raw?.trim().toLowerCase();
    if (!value) return "";
    return t(KEYS[value] ?? "deviceType.unknown");
}
