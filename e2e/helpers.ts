import { expect, type Locator, type Page } from "@playwright/test";

// Fails the test on any console error or uncaught exception.
export function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  return () => expect(errors, "console errors").toEqual([]);
}

// Opens the demo panel and jumps to a state by its label.
export async function jump(page: Page, label: string) {
  await page.goto("/?demo");
  const panel = page.getByRole("dialog", { name: "Demo panel" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: label, exact: true }).click();
  await expect(panel).toBeHidden();
}

// A small white PNG, enough for the mock label reader.
export const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6XkU8kAAAAASUVORK5CYII=", "base64",
);

// Answers come from the real OpenAI agent, so give them time and check that one arrived, not its wording.
export const AGENT_TIMEOUT = 45_000;
export const agentAnswers = (sheet: Locator) => sheet.getByTestId("agent-answer");
