import { expect, test } from "@playwright/test";
import { AGENT_TIMEOUT, agentAnswers, jump, watchConsole } from "./helpers";

test("tapping a vital tile opens its chart in the sheet", async ({ page }) => {
  const noErrors = watchConsole(page);
  await jump(page, "Home after onboarding");
  await page.getByRole("article", { name: /^Sleep,/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("img", { name: /^Sleep, last \d+ days/ })).toBeVisible();
  await page.screenshot({ path: ".e2e/chart-tile.png" });

  await expect(agentAnswers(sheet)).toHaveCount(1, { timeout: AGENT_TIMEOUT });
  // A follow-up about another vital shows that chart above its answer
  await sheet.getByRole("textbox").fill("How many steps did he take?");
  await sheet.getByRole("textbox").press("Enter");
  await expect(sheet.getByRole("img", { name: /^Steps, last \d+ days/ })).toBeVisible();
  await expect(agentAnswers(sheet)).toHaveCount(2, { timeout: AGENT_TIMEOUT });
  await expect(sheet.getByRole("alert")).toHaveCount(0);
  noErrors();
});

test("asking about a chart from the home shows it in the sheet", async ({ page }) => {
  const noErrors = watchConsole(page);
  await jump(page, "Home after onboarding");
  await page.getByPlaceholder("Message CareAgent").fill("Is his blood oxygen okay?");
  await page.getByPlaceholder("Message CareAgent").press("Enter");
  await expect(page.getByRole("dialog").getByRole("img", { name: /^Blood oxygen, last \d+ days/ })).toBeVisible();
  await expect(agentAnswers(page.getByRole("dialog"))).toHaveCount(1, { timeout: AGENT_TIMEOUT });
  await page.screenshot({ path: ".e2e/chart-ask.png" });
  noErrors();
});
