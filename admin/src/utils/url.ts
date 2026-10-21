// Browsers copy an address percent-encoded, so "Carinás" pastes as "Carin%C3%A1s". decodeURI
// leaves reserved escapes alone, so the link still points at the same place.
export function readableUrl(raw: string): string {
    try {
        return decodeURI(raw);
    } catch (err) {
        if (err instanceof URIError) return raw;
        throw err;
    }
}
