import { createHmac, timingSafeEqual } from "node:crypto";

// "Return to admin" token for impersonation: who the admin is, whom they're viewing as, and when
// it expires, signed with a server-only key so it can't be forged or edited in the browser.
export type ImpersonationClaims = {
  adminId: string;
  targetId: string;
  expiresAt: number;
};

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (body: string, key: string) =>
  createHmac("sha256", key).update(body).digest("base64url");

export function signImpersonation(
  claims: ImpersonationClaims,
  key: string,
): string {
  const body = b64(JSON.stringify(claims));
  return `${body}.${sign(body, key)}`;
}

export function verifyImpersonation(
  token: string | undefined,
  key: string,
  now = Date.now(),
): ImpersonationClaims | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body, key));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given))
    return null;
  try {
    const claims = JSON.parse(
      Buffer.from(body, "base64url").toString(),
    ) as ImpersonationClaims;
    return claims.expiresAt > now ? claims : null;
  } catch {
    return null;
  }
}
