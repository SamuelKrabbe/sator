/** Protegido: `new URL` lança com valor sem esquema, e uma linha ruim derrubaria a lista toda. */
export function siteLabel(url: string): string {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
}
