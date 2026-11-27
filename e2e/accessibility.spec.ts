import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { deleteUser, sampleQuestions, signIn } from "./helpers";

// Automated WCAG 2.1 A/AA scan of the main screens; fails on serious or critical issues.
async function scan(page: import("@playwright/test").Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const bad = violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    bad.map(
      (v) =>
        `${page.url()} ${v.id}: ${v.help} -> ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary ?? ""}`).join(" | ")}`,
    ),
  ).toEqual([]);
}

test.describe("accessibility", () => {
  const email = `e2e-a11y-${Date.now()}@example.test`;
  test.afterAll(async () => deleteUser(email));

  test("public pages", async ({ page }, info) => {
    for (const path of ["/", "/login", "/privacy"]) {
      await page.goto(path);
      await scan(page);
      await page.screenshot({
        path: info.outputPath(`public${path.replace(/\//g, "_") || "_"}.png`),
        fullPage: true,
      });
    }
  });

  test("app pages and test flow", async ({ page, context }, info) => {
    await signIn(context, email);
    for (const path of [
      "/dashboard",
      "/tests/new",
      "/import",
      "/history",
      "/analytics",
      "/revision",
      "/settings",
    ]) {
      await page.goto(path);
      await scan(page);
    }

    await page.goto("/import");
    await page
      .getByLabel("Question JSON")
      .fill(JSON.stringify(sampleQuestions));
    await page.getByRole("button", { name: "Parse and preview" }).click();
    await scan(page);
    await page.getByRole("button", { name: /Create test/ }).click();
    await scan(page);
    await page.getByRole("button", { name: "Start test" }).click();
    await page.getByText("Frank").click();
    // Let the save finish (and button state transitions settle) before measuring contrast.
    await expect(page.getByText("All answers saved")).toBeVisible();
    await scan(page);
    await page.screenshot({
      path: info.outputPath("runner.png"),
      fullPage: true,
    });

    // Keyboard: options are native radios, reachable and selectable without a mouse.
    await page.getByRole("radio", { name: /Frank/ }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: /Secretive/ })).toBeChecked();

    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await page.getByRole("button", { name: "Submit test" }).click();
    await page.waitForURL("**/results/**");
    await scan(page);
    await page.screenshot({
      path: info.outputPath("result.png"),
      fullPage: true,
    });
  });
});
