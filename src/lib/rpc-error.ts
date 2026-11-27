// Database functions raise these codes as the error message (see migrations).
const KNOWN = [
  "not_found",
  "not_started",
  "already_submitted",
  "time_expired",
  "not_submitted",
  "invalid_input",
  "no_questions",
  "insufficient_credits",
  "no_eligible_questions",
  "rate_limited",
] as const;

export type RpcCode = (typeof KNOWN)[number] | "unknown";

export function rpcCode(error: { message?: string } | null): RpcCode | null {
  if (!error) return null;
  return KNOWN.find((k) => error.message === k) ?? "unknown";
}
