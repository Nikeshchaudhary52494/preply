import { expect, test } from "@playwright/test";
import { admin, deleteUser, sampleQuestions, signIn } from "./helpers";

test("admin can view the app as a user and come back", async ({
  page,
  context,
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "admin flow covered on desktop");
  const stamp = Date.now();
  const adminEmail = `e2e-va-admin-${stamp}@example.test`;
  const userEmail = `e2e-va-user-${stamp}@example.test`;

  const userCtx = await browser.newContext();
  const userId = await signIn(userCtx, userEmail); // the user exists and has signed in once
  await userCtx.close();
  const adminId = await signIn(context, adminEmail);
  await admin.from("profiles").update({ role: "admin" }).eq("id", adminId);

  await page.goto(`/admin?q=${encodeURIComponent(userEmail)}`);
  const userRow = page.locator("tbody tr", { hasText: userEmail });
  await userRow.getByRole("button", { name: "View as" }).click();

  await page.waitForURL("**/dashboard");
  await expect(
    page.getByRole("status").filter({ hasText: "Viewing as" }),
  ).toContainText(userEmail);
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);

  // Acting as the user: an imported test lands on their account.
  await page.goto("/import");
  await page.getByLabel("Question JSON").fill(JSON.stringify(sampleQuestions));
  await page.getByRole("button", { name: "Parse and preview" }).click();
  await page.getByRole("button", { name: /Create test/ }).click();
  await expect(page.getByRole("button", { name: "Start test" })).toBeVisible();
  const sessionId = page.url().split("/tests/")[1];
  const { data: s } = await admin
    .from("test_sessions")
    .select("user_id")
    .eq("id", sessionId)
    .single();
  expect(s?.user_id).toBe(userId);
  await expect(page.getByText("Viewing as")).toBeVisible(); // banner also on the test screen

  await page.getByRole("button", { name: "Back to admin" }).click();
  await page.waitForURL("**/admin");
  await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();
  await expect(page.getByText("Viewing as")).toHaveCount(0);

  // No "View as" on admin accounts.
  await page.goto(`/admin?q=${encodeURIComponent(adminEmail)}`);
  await expect(
    page
      .locator("tbody tr", { hasText: adminEmail })
      .getByRole("button", { name: "View as" }),
  ).toHaveCount(0);

  const { data: log } = await admin
    .from("admin_audit_log")
    .select("action, target_user_id")
    .eq("admin_id", adminId)
    .order("created_at");
  expect(log).toEqual([
    { action: "impersonate_start", target_user_id: userId },
    { action: "impersonate_stop", target_user_id: userId },
  ]);

  await deleteUser(adminEmail);
  await deleteUser(userEmail);
});
