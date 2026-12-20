export function getSafeRedirectPath(value: string | null, fallback = "/app") {
  if (!value || !value.startsWith("/")) return fallback;

  try {
    const base = new URL("https://focuspair.local");
    const destination = new URL(value, base);
    if (destination.origin !== base.origin) return fallback;
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return fallback;
  }
}
