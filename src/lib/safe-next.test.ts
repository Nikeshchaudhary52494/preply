import { expect, test } from "vitest";
import { safeNext } from "./safe-next";

test("keeps same-origin paths", () => {
  expect(safeNext("/dashboard")).toBe("/dashboard");
  expect(safeNext("/tests/abc?x=1")).toBe("/tests/abc?x=1");
});

test("rejects off-site and malformed targets", () => {
  for (const bad of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "evil",
    "",
    null,
    undefined,
    42,
  ]) {
    expect(safeNext(bad)).toBe("/dashboard");
  }
});
