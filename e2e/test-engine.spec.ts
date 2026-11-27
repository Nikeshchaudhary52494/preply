import { expect, type Page, test } from "@playwright/test";
import { admin, deleteUser, sampleQuestions, signIn } from "./helpers";

async function importSample(page: Page, duration = 10) {
  await page.goto("/import");
  await page.getByLabel("Question JSON").fill(JSON.stringify(sampleQuestions));
  await page.getByRole("button", { name: "Parse and preview" }).click();
  await expect(page.getByText("3 questions")).toBeVisible();
  await page.getByLabel("Total duration (minutes)").fill(String(duration));
  await page.getByRole("button", { name: /Create test/ }).click();
  await expect(page.getByRole("button", { name: "Start test" })).toBeVisible();
  return page.url().split("/tests/")[1];
}

test.describe("test engine", () => {
  const email = `e2e-engine-${Date.now()}@example.test`;
  test.beforeEach(async ({ context }) => signIn(context, email));
  test.afterAll(async () => deleteUser(email));

  test("import, take, autosave, refresh, submit, review", async ({ page }) => {
    const sessionId = await importSample(page);

    await page.getByRole("button", { name: "Start test" }).click();
    await expect(page.getByRole("timer")).toBeVisible();

    // Answers and explanations must not be in the page during the test.
    const html = await page.content();
    expect(html).not.toContain("EXPLAIN-1");
    expect(html).not.toContain("correct_option");

    await page.getByText("Frank").click(); // Q1 correct
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText("Garrulous").click(); // Q2 wrong
    await page.getByRole("button", { name: "Mark for review" }).click();
    await expect(page.getByText("All answers saved")).toBeVisible();

    // Refresh restores answers, the review flag and the running timer.
    const before = await page.getByRole("timer").textContent();
    await page.reload();
    await expect(page.getByRole("radio", { name: /Frank/ })).toBeChecked();
    await page
      .getByRole("button", { name: /Question 2: answered, marked for review/ })
      .click();
    await expect(page.getByRole("radio", { name: /Garrulous/ })).toBeChecked();
    const after = await page.getByRole("timer").textContent();
    expect(after! <= before!).toBe(true);
    expect(after).not.toBe("10:00");

    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(
      page.getByText("2 of 3 answered · 1 unanswered · 1 marked for review"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Submit test" }).click();

    await page.waitForURL(`**/results/${sessionId}`);
    await expect(page.getByText("1 / 3")).toBeVisible();
    await expect(page.getByText("50%")).toBeVisible();
    for (const n of ["EXPLAIN-1", "EXPLAIN-2", "EXPLAIN-3"]) {
      await expect(page.getByText(n, { exact: false })).toBeVisible();
    }
    await expect(page.getByText("Unanswered").first()).toBeVisible();

    // Submitted tests can't be reopened for answering.
    await page.goto(`/tests/${sessionId}`);
    await page.waitForURL(`**/results/${sessionId}`);
  });

  test("network loss keeps answers locally and syncs on reconnect", async ({
    page,
    context,
  }) => {
    const sessionId = await importSample(page);
    await page.getByRole("button", { name: "Start test" }).click();
    await expect(page.getByRole("timer")).toBeVisible();

    await context.setOffline(true);
    await page.getByText("Frank").click();
    await expect(
      page.getByText(/Offline\. Answers are kept on this device/),
    ).toBeVisible();
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.getByText("All answers saved")).toBeVisible({
      timeout: 15_000,
    });

    const { data } = await admin
      .from("question_attempts")
      .select("selected_option")
      .eq("test_session_id", sessionId)
      .not("selected_option", "is", null);
    expect(data).toEqual([{ selected_option: "A" }]);
  });

  test("timer expiry submits automatically", async ({ page }) => {
    const sessionId = await importSample(page, 1);
    await page.getByRole("button", { name: "Start test" }).click();
    await page.getByText("Frank").click();
    await expect(page.getByText("All answers saved")).toBeVisible();

    // Fast-forward the server clock: 4 seconds left.
    await admin
      .from("test_sessions")
      .update({ started_at: new Date(Date.now() - 56_000).toISOString() })
      .eq("id", sessionId);
    await page.reload();
    await page.waitForURL(`**/results/${sessionId}`, { timeout: 20_000 });
    await expect(page.getByText("1 / 3")).toBeVisible();
  });
});
