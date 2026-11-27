import { expect, test } from "@playwright/test";
import { deleteUser, sampleQuestions, signIn } from "./helpers";

test.describe("weekly revision", () => {
  const email = `e2e-rev-${Date.now()}@example.test`;
  test.beforeEach(async ({ context }) => signIn(context, email));
  test.afterAll(async () => deleteUser(email));

  test("wrong answers -> revision -> mastered; originals intact", async ({
    page,
  }) => {
    await page.goto("/revision");
    await expect(page.getByText("Nothing to revise this week")).toBeVisible();

    // Take a test: Q1 wrong, Q2 right, Q3 unanswered.
    await page.goto("/import");
    await page
      .getByLabel("Question JSON")
      .fill(JSON.stringify(sampleQuestions));
    await page.getByRole("button", { name: "Parse and preview" }).click();
    await page.getByRole("button", { name: /Create test/ }).click();
    await page.getByRole("button", { name: "Start test" }).click();
    await page.getByText("Secretive").click();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText("Laconic").click();
    await expect(page.getByText("All answers saved")).toBeVisible();
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await page.getByRole("button", { name: "Submit test" }).click();
    await page.waitForURL("**/results/**");
    const originalResult = page.url();

    await page.goto("/revision");
    await expect(page.getByText("1 question to revise")).toBeVisible();
    await page.getByText("See the 1 question").click();
    await expect(
      page.getByText("Choose the synonym of 'Candid'."),
    ).toBeVisible();
    await page.getByRole("button", { name: /Start revision/ }).click();
    await page.getByRole("button", { name: "Start test" }).click();
    await expect(page.getByText("Question 1 of 1")).toBeVisible();
    await page.getByText("Frank").click();
    await expect(page.getByText("All answers saved")).toBeVisible();
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await page.getByRole("button", { name: "Submit test" }).click();
    await page.waitForURL("**/results/**");
    await expect(page.getByText("Corrected")).toBeVisible();

    await page.goto("/revision");
    await expect(page.getByText("Nothing to revise this week")).toBeVisible();
    await expect(page.getByText("100% corrected")).toBeVisible();

    // The original attempt still shows the wrong answer.
    await page.goto(`${originalResult}?show=incorrect`);
    await expect(page.getByText("Incorrect (1)")).toBeVisible();
    await expect(
      page.getByText("Choose the synonym of 'Candid'."),
    ).toBeVisible();

    // Manually add a correctly answered question to the revision list.
    await page.goto(`${originalResult}?show=correct`);
    await page.getByRole("button", { name: "Add to revision" }).click();
    await expect(
      page.getByRole("button", { name: "Remove from revision" }),
    ).toBeVisible();
    await page.goto("/revision");
    await expect(page.getByText("1 question to revise")).toBeVisible();
  });
});

test("revision page layout (screenshot)", async ({ page, context }, info) => {
  const email = `e2e-revshot-${Date.now()}@example.test`;
  await signIn(context, email);
  await page.goto("/import");
  await page.getByLabel("Question JSON").fill(JSON.stringify(sampleQuestions));
  await page.getByRole("button", { name: "Parse and preview" }).click();
  await page.getByRole("button", { name: /Create test/ }).click();
  await page.getByRole("button", { name: "Start test" }).click();
  await page.getByText("Secretive").click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByText("Wordy").click();
  await expect(page.getByText("All answers saved")).toBeVisible();
  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await page.getByRole("button", { name: "Submit test" }).click();
  await page.waitForURL("**/results/**");
  await page.goto("/revision");
  await page.getByText("See the 2 questions").click();
  await page.screenshot({
    path: info.outputPath("revision.png"),
    fullPage: true,
  });
  await deleteUser(email);
});
