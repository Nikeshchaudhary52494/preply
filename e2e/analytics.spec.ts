import { expect, test } from "@playwright/test";
import { admin, deleteUser, signIn } from "./helpers";

// Seed completed tests directly, then check every surface shows the same numbers.
async function seed(userId: string) {
  const day = (offset: number, hour: number) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + offset);
    d.setUTCHours(hour, 0, 0, 0); // 06:00/07:00 UTC = 11:30/12:30 IST, safely mid-day
    return d.toISOString();
  };
  const base = {
    user_id: userId,
    difficulty: "Hard",
    duration_seconds: 600,
    status: "submitted",
    test_type: "imported",
    question_count: 4,
  };
  const rows = [
    {
      ...base,
      exam_name: "SSC CGL",
      topic: "English",
      started_at: day(-1, 5),
      submitted_at: day(-1, 6),
      correct_count: 2,
      incorrect_count: 2,
      unanswered_count: 0,
      accuracy: 50,
      score: 2,
      max_score: 4,
    },
    {
      ...base,
      exam_name: "SSC CGL",
      topic: "English",
      started_at: day(-1, 6),
      submitted_at: day(-1, 7),
      correct_count: 4,
      incorrect_count: 0,
      unanswered_count: 0,
      accuracy: 100,
      score: 4,
      max_score: 4,
    },
    {
      ...base,
      exam_name: "SSC CHSL",
      topic: "Modern History",
      started_at: day(-3, 5),
      submitted_at: day(-3, 6),
      correct_count: 1,
      incorrect_count: 3,
      unanswered_count: 0,
      accuracy: 25,
      score: 1,
      max_score: 4,
    },
    {
      ...base,
      exam_name: "SSC CGL",
      topic: "English",
      status: "ready",
      started_at: null,
      submitted_at: null,
    },
  ];
  const { error } = await admin.from("test_sessions").insert(rows);
  if (error) throw error;
}

test.describe("history and analytics", () => {
  const email = `e2e-analytics-${Date.now()}@example.test`;
  test.beforeEach(async ({ context }) => {
    const id = await signIn(context, email);
    const { count } = await admin
      .from("test_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", id);
    if (!count) await seed(id);
  });
  test.afterAll(async () => deleteUser(email));

  test("dashboard, analytics and history agree with the database", async ({
    page,
  }, info) => {
    await page.goto("/dashboard");
    const tile = (label: string) =>
      page.locator("[data-slot=card]", { hasText: label }).first();
    await expect(tile("Tests completed")).toContainText("3");
    // 7 correct / 12 answered = 58%
    await expect(tile("Overall accuracy")).toContainText("58%");
    await expect(tile("Questions attempted")).toContainText("12");
    await expect(page.locator("rect[aria-label^='2 tests on']")).toHaveCount(1);
    await expect(page.locator("rect[aria-label^='1 test on']")).toHaveCount(1);
    await page.screenshot({
      path: info.outputPath("dashboard.png"),
      fullPage: true,
    });

    await page.goto("/analytics?range=7");
    await expect(tile("Tests completed")).toContainText("3");
    await expect(tile("Accuracy")).toContainText("58%");
    // Daily average for the day with two tests: (50 + 100) / 2 = 75%
    await page.getByText("View as table").nth(1).click();
    await expect(page.getByRole("cell", { name: "75%" })).toBeVisible();
    await page.screenshot({
      path: info.outputPath("analytics.png"),
      fullPage: true,
    });

    await page.goto("/history");
    await expect(page.getByText("4 tests")).toBeVisible();
    await page.getByLabel("Exam or topic").fill("history");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByText("1 test", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("cell", { name: /Modern History/ }),
    ).toBeVisible();
    await page.goto("/history?result=high");
    await expect(page.getByText("1 test", { exact: true })).toBeVisible();
  });
});
