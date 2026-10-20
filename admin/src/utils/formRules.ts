// The API's `httpurl` answers a bare host with a 400 and no code, so forms catch it first.
export function isWebsiteUrl(value: string): boolean {
    return value === "" || /^https?:\/\/\S+\.\S+/.test(value);
}

// Loose on purpose: the API's `email` rule is the authority; this only catches a typo early.
export function isEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
