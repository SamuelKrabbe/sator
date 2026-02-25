export function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const [, payload] = token.split(".");
    const { exp } = JSON.parse(atob(payload));
    return !exp || exp < Math.floor(Date.now() / 1000);
  } catch {
    return true;
  }
}
