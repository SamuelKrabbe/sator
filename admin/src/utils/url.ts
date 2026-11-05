/** Navegadores copiam um endereço com percent-encoding, então "Carinás" cola como "Carin%C3%A1s".
    O decodeURI não mexe em escapes reservados, então o link aponta para o mesmo lugar. */
export function readableUrl(raw: string): string {
    try {
        return decodeURI(raw);
    } catch (err) {
        if (err instanceof URIError) return raw;
        throw err;
    }
}
