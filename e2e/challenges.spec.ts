import { expect, type Page, test } from "@playwright/test";
import { admin, deleteUser, sampleQuestions, signIn } from "./helpers";

const stamp = Date.now();
const adminEmail = `e2e-admin-${stamp}@example.test`;
const riya = `e2e-riya-${stamp}@example.test`;
const arjun = `e2e-arjun-${stamp}@example.test`;

async function takeChallenge(page: Page, title: string, answers: string[]) {
  await page.goto("/challenges");
  const card = page.locator("[data-slot=card]", { hasText: title });
  await card.getByRole("button", { name: "Start challenge" }).click();
  await page.getByRole("button", { name: "Start test" }).click();
  for (const [i, a] of answers.entries()) {
    await page.getByText(a, { exact: true }).click();
    if (i < answers.length - 1)
      await page.getByRole("button", { name: "Next" }).click();
  }
  await expect(page.getByText("All answers saved")).toBeVisible();
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await page.getByRole("button", { name: "Submit test" }).click();
  await page.waitForURL("**/results/**");
}

test.describe.serial("admin, challenges and leaderboards", () => {
  test.afterAll(async () => {
    for (const e of [adminEmail, riya, arjun]) await deleteUser(e);
  });

  test("email + password login works through the login form", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const id = await signIn(ctx, adminEmail); // creates the password user
    await admin.from("profiles").update({ role: "admin" }).eq("id", id);
    const fresh = await browser.newContext();
    const page = await fresh.newPage();
    await page.goto("/login");
    await page.getByLabel("Email").fill(adminEmail);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in with email" }).click();
    await expect(page.getByText("Wrong email or password.")).toBeVisible();
    await page.getByLabel("Password").fill("e2e-password-123");
    await page.getByRole("button", { name: "Sign in with email" }).click();
    await page.waitForURL("**/dashboard");
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();
    await fresh.close();
    await ctx.close();
  });

  test("non-admins cannot open the admin panel", async ({ page, context }) => {
    await signIn(context, riya);
    await page.goto("/admin");
    await expect(page.getByText("Not found")).toBeVisible();
    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
  });

  test("admin publishes challenges; candidates compete; leaderboards rank them", async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    await signIn(adminCtx, adminEmail);
    const a = await adminCtx.newPage();

    const publish = async (title: string, forEmail?: string) => {
      await a.goto("/admin/challenges/new");
      await a.getByLabel("Title").fill(title);
      await a.getByLabel("Exam").fill("SSC CGL");
      await a.getByLabel("Subject / topic").fill("English");
      if (forEmail) {
        await a.getByLabel("One user only").check();
        await a.getByLabel("User's email").fill(forEmail);
      }
      await a
        .getByLabel("Questions JSON")
        .fill(JSON.stringify(sampleQuestions));
      await a.getByRole("button", { name: "Publish challenge" }).click();
      await a.waitForURL("**/challenges/**");
    };
    await publish(`Vocab sprint ${stamp}`);
    await expect(
      a.getByText("No one has finished this challenge yet."),
    ).toBeVisible();

    const riyaCtx = await browser.newContext();
    await signIn(riyaCtx, riya);
    const arjunCtx = await browser.newContext();
    await signIn(arjunCtx, arjun);
    await publish(`Just for Riya ${stamp}`, riya);

    // Riya: 1 of 3 correct. Arjun: 3 of 3.
    const r = await riyaCtx.newPage();
    await takeChallenge(r, `Vocab sprint ${stamp}`, [
      "Frank",
      "Wordy",
      "Acomodate",
    ]);
    const j = await arjunCtx.newPage();
    await takeChallenge(j, `Vocab sprint ${stamp}`, [
      "Frank",
      "Laconic",
      "Accommodate",
    ]);
    await j.getByRole("link", { name: "View leaderboard" }).click();

    const rows = j.locator("tbody tr");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("3 / 3");
    await expect(rows.nth(0)).toContainText("(you)");
    await expect(rows.nth(1)).toContainText("1 / 3");

    // One ranked attempt: the challenge card now shows the score instead of Start.
    await j.goto("/challenges");
    await expect(j.getByText("Your marks: 3 / 3")).toBeVisible();
    // Individual challenge: only Riya sees it.
    await expect(j.getByText(`Just for Riya ${stamp}`)).toHaveCount(0);
    await r.goto("/challenges");
    await expect(r.getByText(`Just for Riya ${stamp}`)).toBeVisible();

    // Exam + topic leaderboard.
    await j.goto("/leaderboard?exam=SSC+CGL&topic=English");
    await expect(j.locator("tbody tr").first()).toContainText("3 / 3");

    // Admin sees platform numbers and the users.
    await a.goto("/admin");
    await expect(a.getByRole("cell", { name: riya }).first()).toBeVisible();
    await expect(
      a.getByRole("link", { name: `Vocab sprint ${stamp}` }),
    ).toBeVisible();

    for (const c of [adminCtx, riyaCtx, arjunCtx]) await c.close();
  });
});
