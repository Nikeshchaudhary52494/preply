import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { deleteUser, signIn } from "./helpers";

test("import page builds a prompt for ChatGPT/Gemini", async ({
  page,
  context,
}, info) => {
  const email = `e2e-prompt-${Date.now()}@example.test`;
  await signIn(context, email);
  await page.goto("/import");
  // No browser suggestion pop-ups on the text fields.
  await expect(page.locator("datalist")).toHaveCount(0);
  await expect(page.getByLabel("Exam")).toHaveAttribute("autocomplete", "off");

  await page.getByLabel("Exam").fill("SSC CGL");
  await page.getByLabel("Subject / topic").fill("Indian Polity");
  await page.getByLabel("Number of questions").fill("10");
  await page.getByLabel("Difficulty").selectOption("Very Hard");
  await page.getByRole("button", { name: "Get prompt" }).click();

  const prompt = await page.getByLabel("Prompt").inputValue();
  expect(prompt).toContain("Generate exactly 10 original");
  expect(prompt).toContain("- Exam: SSC CGL");
  expect(prompt).toContain("- Subject/topic: Indian Polity");
  expect(prompt).toContain("- Difficulty: Very Hard");
  await expect(
    page.getByRole("link", { name: /Open ChatGPT/ }),
  ).toHaveAttribute("href", "https://chatgpt.com/");
  await expect(page.getByRole("link", { name: /Open Gemini/ })).toHaveAttribute(
    "href",
    "https://gemini.google.com/app",
  );
  await expect(
    page.getByRole("link", { name: /Paste questions/ }),
  ).toHaveAttribute("href", "#paste-json");
  // Fields keep their values after the action.
  await expect(page.getByLabel("Exam")).toHaveValue("SSC CGL");
  await expect(page.getByLabel("Difficulty")).toHaveValue("Very Hard");

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(
    violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => v.id),
  ).toEqual([]);

  await page.screenshot({
    path: info.outputPath("import-prompt.png"),
    fullPage: true,
  });
  await page
    .getByLabel("Difficulty")
    .screenshot({ path: info.outputPath("select.png") });
  await deleteUser(email);
});
