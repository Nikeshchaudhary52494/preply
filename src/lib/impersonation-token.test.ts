import { expect, test } from "vitest";
import { signImpersonation, verifyImpersonation } from "./impersonation-token";

const key = "server-secret";
const claims = { adminId: "admin-1", targetId: "user-2", expiresAt: 2_000 };

test("valid token round-trips", () => {
  expect(
    verifyImpersonation(signImpersonation(claims, key), key, 1_000),
  ).toEqual(claims);
});

test("tampered, re-targeted, wrong-key and expired tokens are rejected", () => {
  const token = signImpersonation(claims, key);
  const [, mac] = token.split(".");
  const forgedBody = Buffer.from(
    JSON.stringify({ ...claims, targetId: "someone-else" }),
  ).toString("base64url");
  expect(verifyImpersonation(`${forgedBody}.${mac}`, key, 1_000)).toBeNull();
  expect(verifyImpersonation(token, "other-key", 1_000)).toBeNull();
  expect(verifyImpersonation(token, key, 3_000)).toBeNull();
  expect(verifyImpersonation("garbage", key, 1_000)).toBeNull();
  expect(verifyImpersonation(undefined, key, 1_000)).toBeNull();
});
