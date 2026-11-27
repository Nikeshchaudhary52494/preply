import { expect, test } from "@playwright/test";
import { admin, signIn } from "./helpers";

test("account deletion removes the user and their data", async ({
  page,
  context,
}) => {
  const email = `e2e-delete-${Date.now()}@example.test`;
  const userId = await signIn(context, email);

  // Some data to delete: a session row.
  await admin.from("test_sessions").insert({
    user_id: userId,
    exam_name: "SSC CGL",
    topic: "English",
    difficulty: "Hard",
    question_count: 1,
    duration_seconds: 600,
    test_type: "imported",
  });

  await page.goto("/settings");
  await expect(page.getByRole("main").getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Delete account" }).click();
  const confirm = page.getByRole("button", { name: "Delete permanently" });
  await expect(confirm).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await confirm.click();
  await page.waitForURL((url) => url.pathname === "/");

  const { data } = await admin.auth.admin.getUserById(userId);
  expect(data.user).toBeNull();
  const { count } = await admin
    .from("test_sessions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  expect(count).toBe(0);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
  await expect(page.getByText("Please sign in to continue.")).toBeVisible();
});

test("time zone setting saves and stays selected", async ({
  page,
  context,
}) => {
  const email = `e2e-tz-${Date.now()}@example.test`;
  const userId = await signIn(context, email);
  await page.goto("/settings");
  await page.getByLabel("Time zone").selectOption("Europe/London");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Time zone saved")).toBeVisible();
  await expect(page.getByLabel("Time zone")).toHaveValue("Europe/London");
  const { data } = await admin
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .single();
  expect(data?.timezone).toBe("Europe/London");
  await admin.auth.admin.deleteUser(userId);
});
