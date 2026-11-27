import { expect, type Page, test } from "@playwright/test";
import { admin, deleteUser, signIn } from "./helpers";

async function fillCreateForm(page: Page, count: number, instructions = "") {
  await page.goto("/tests/new");
  await page.getByLabel("Exam").fill("SSC CGL");
  await page.getByLabel("Subject / topic").fill("Indian Polity");
  await page.getByLabel(/Number of questions/).fill(String(count));
  if (instructions) await page.getByLabel(/Topic focus/).fill(instructions);
}

const balanceOf = async (userId: string) =>
  (
    await admin
      .from("credit_balances")
      .select("balance")
      .eq("user_id", userId)
      .single()
  ).data!.balance;

test.describe("AI generation and credits", () => {
  const email = `e2e-gen-${Date.now()}@example.test`;
  let userId = "";
  test.beforeEach(async ({ context }) => {
    userId = await signIn(context, email);
  });
  test.afterAll(async () => deleteUser(email));

  test("generates a validated test, charges exactly the delivered questions", async ({
    page,
  }) => {
    const before = await balanceOf(userId);
    await fillCreateForm(page, 5);
    await expect(page.getByText("Estimated cost: 5 credits")).toBeVisible();
    await page.getByRole("button", { name: "Generate test" }).click();

    // Generation runs in the background, then the start screen appears (timer not started).
    await expect(page.getByRole("button", { name: "Start test" })).toBeVisible({
      timeout: 30_000,
    });
    expect(await balanceOf(userId)).toBe(before - 5);
    const sessionId = page.url().split("/tests/")[1];
    const { data: s } = await admin
      .from("test_sessions")
      .select("status, question_count, test_type")
      .eq("id", sessionId)
      .single();
    expect(s).toEqual({
      status: "ready",
      question_count: 5,
      test_type: "generated",
    });

    // Answers stay hidden during the test.
    await page.getByRole("button", { name: "Start test" }).click();
    await expect(page.getByRole("timer")).toBeVisible();
    expect(await page.content()).not.toContain("MOCK-EXPLANATION");
  });

  test("provider outage fails cleanly and refunds", async ({ page }) => {
    const before = await balanceOf(userId);
    await fillCreateForm(page, 5, "FAIL_PROVIDER");
    await page.getByRole("button", { name: "Generate test" }).click();
    await expect(page.getByText("We couldn't generate this test")).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText(/credits have been refunded/)).toBeVisible();
    expect(await balanceOf(userId)).toBe(before);
    await expect(
      page.getByRole("button", { name: "Copy prompt" }),
    ).toBeVisible();
  });

  test("insufficient credits: no charge, shows the same prompt for self-generation", async ({
    page,
  }) => {
    await admin
      .from("credit_balances")
      .update({ balance: 2 })
      .eq("user_id", userId);
    const jobsBefore = (
      await admin.from("generation_jobs").select("id").eq("user_id", userId)
    ).data!.length;

    await fillCreateForm(page, 5);
    await page.getByLabel("Difficulty").selectOption("Very Hard");
    await expect(page.getByText("Not enough credits")).toBeVisible();
    await page.getByRole("button", { name: "Generate test" }).click();
    await expect(
      page.getByText("You're out of generation credits"),
    ).toBeVisible();

    const prompt = await page.getByLabel("Prompt").inputValue();
    expect(prompt).toContain("Generate exactly 5 original");
    expect(prompt).toContain("- Exam: SSC CGL");
    expect(prompt).toContain("- Subject/topic: Indian Polity");
    expect(prompt).toContain('"correct_option": "A | B | C | D"');
    expect(prompt).toContain("- Difficulty: Very Hard");
    await expect(page.getByLabel("Difficulty")).toHaveValue("Very Hard");
    expect(await balanceOf(userId)).toBe(2);
    expect(
      (await admin.from("generation_jobs").select("id").eq("user_id", userId))
        .data!.length,
    ).toBe(jobsBefore);

    await page.getByRole("link", { name: "Paste questions" }).click();
    await expect(page).toHaveURL(
      /\/import\?exam=SSC\+CGL&topic=Indian\+Polity/,
    );
  });
});
