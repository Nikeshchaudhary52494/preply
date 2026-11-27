// Post-login redirect target. Only same-origin paths are allowed, so a crafted
// ?next=https://evil.example (or //evil.example, /\evil.example) can't bounce users off-site.
export function safeNext(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string" || !next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
