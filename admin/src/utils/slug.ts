/** Espelha o ^[a-z0-9]+(-[a-z0-9]+)*$ da API: sequências de hífen colapsam e as pontas são aparadas. */
export function toSlug(name: string): string {
    return name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // remove acentos
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/[\s-]+/g, "-")
        .replace(/^-|-$/g, "");
}
