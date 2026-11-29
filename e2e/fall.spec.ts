import { expect, test } from "@playwright/test";
import { jump, watchConsole } from "./helpers";

test("fall alert: takeover, He's okay, then the note to Dr. Patel", async ({ page }) => {
  const noErrors = watchConsole(page);
  await jump(page, "Home after onboarding");
  await page.goto("/?demo");
  await page.getByRole("dialog", { name: "Demo panel" }).getByRole("button", { name: "Fire fall alert" }).click();

  const alert = page.getByRole("alertdialog", { name: "Dad may have fallen" });
  await expect(alert).toBeVisible();
  await expect(alert.getByText(/hard fall/)).toBeVisible();
  await expect(alert.getByText("418 Alder Lane, Sacramento")).toBeVisible();
  await expect(alert.getByText(/penicillin/)).toBeVisible();
  await expect(alert.getByRole("link", { name: "Call 911" })).toHaveAttribute("href", "tel:911");
  await expect(alert.getByRole("link", { name: "Call Dad" })).toHaveAttribute("href", /^tel:/);
  await alert.getByRole("button", { name: "He's okay, I talked to him" }).click();

  await expect(alert).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dad's okay");
  await expect(page.getByText("You checked in with Dad after the fall alert")).toBeVisible();
  await page.getByRole("button", { name: "Send note" }).click();

  const note = page.getByRole("dialog", { name: "Note to Dr. Patel" });
  await expect(note.getByRole("textbox", { name: "Note", exact: true })).toHaveValue(/detected a hard fall/);
  await expect(note.getByText("Tapping Send is your approval. Nothing is sent until you do.")).toBeVisible();
  await note.getByRole("button", { name: "Send note" }).click();
  await expect(page.getByText("Note sent to Dr. Patel's office")).toBeVisible();
  await page.getByRole("button", { name: /What CareAgent did/ }).click();
  await expect(page.getByText("Sent a note to Dr. Patel's office about the fall")).toBeVisible();
  noErrors();
});
