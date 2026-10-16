// Guarded: `new URL` throws on a value without a scheme, and one bad row
// would take the whole list down with it.
export function siteLabel(url: string): string {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
}
