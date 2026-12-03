import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";

test("registers, uses authenticated practice, and deletes the account", async ({
  page,
}) => {
  test.skip(
    !process.env.ARENA_E2E_BACKEND,
    "Requires a disposable API and PostgreSQL with local signup enabled.",
  );
  const username = "browser_" + randomUUID().slice(0, 8);
  const password = "disposable-Password-123";
  await page.goto("/register");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email").fill(username + "@example.test");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome, " + username }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Practice problems" }).click();
  await page.getByRole("button", { name: "Bookmark Signal Pair" }).click();
  await expect(
    page.getByRole("button", { name: "Bookmark Signal Pair" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.goto("/bookmarks");
  await expect(page.getByRole("link", { name: "Signal Pair" })).toBeVisible();
  await page.goto("/study-lists");
  await page.getByLabel("List name").fill("Arrays revision");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.getByLabel("Bookmarked problem").selectOption("signal-pair");
  await page.getByRole("button", { name: "Add problem" }).click();
  await page
    .getByLabel("Notes for Signal Pair")
    .fill("Review how duplicate readings count.");
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().includes("/study-lists/"),
  );
  await page.getByRole("button", { name: "Save notes" }).click();
  expect((await saved).status()).toBe(204);
  await page.reload();
  await expect(page.getByLabel("Notes for Signal Pair")).toHaveValue(
    "Review how duplicate readings count.",
  );
  await page.goto("/problems/signal-pair?language=c");
  const editor = page.locator(".monaco-editor textarea");
  await expect(editor).toBeVisible();
  const synced = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().endsWith("/signal-pair/drafts"),
  );
  await editor.press("End");
  await page.keyboard.insertText(" /* saved by browser */");
  expect((await synced).status()).toBe(204);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Resume practice" }).click();
  await expect(page.getByLabel("Programming language")).toHaveValue("c");
  await page.goto("/settings");
  await expect(
    page.getByLabel("Share my practice profile publicly"),
  ).not.toBeChecked();
  await page.getByLabel("Share my practice profile publicly").check();
  await page.getByLabel("Include top topics and contest results").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByRole("link", { name: "@" + username }).click();
  await expect(
    page.getByRole("heading", { name: "Strongest topics" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Contest results" }),
  ).toBeVisible();
  await page.goto("/settings");
  await page.getByLabel("Confirm password").fill(password);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(
    page.getByRole("heading", { name: "Code. Compete. Conquer." }),
  ).toBeVisible();
});
