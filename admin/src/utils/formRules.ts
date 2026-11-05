/** O `httpurl` da API responde a um host puro com 400 sem código, então os formulários o pegam antes. */
export function isWebsiteUrl(value: string): boolean {
    return value === "" || /^https?:\/\/\S+\.\S+/.test(value);
}

/** Frouxo de propósito: a regra `email` da API é a autoridade; isto só pega um erro de digitação cedo. */
export function isEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
