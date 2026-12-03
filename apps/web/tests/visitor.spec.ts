import { test, expect } from "@playwright/test";
test("runs the illustrative algorithm and browses the original catalog", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Code. Compete. Conquer." }),
  ).toBeVisible();
  await page.getByLabel("Input", { exact: true }).fill("4 0 0 0 0 0");
  await page.getByRole("button", { name: "Run demo" }).click();
  await expect(page.getByRole("status")).toHaveText("6 matching pairs");
  await page.getByRole("link", { name: "Explore problems" }).click();
  await page.getByLabel("Search problems").fill("checkpoint");
  await expect(
    page.getByRole("link", { name: "Checkpoint Relay" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Checkpoint Relay" }).click();
  await expect(
    page.getByRole("heading", { name: "Checkpoint Relay" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Hints" }).click();
  await page.getByRole("button", { name: "Reveal hint 1" }).click();
  await expect(page.getByText("Every lane has unit cost.")).toBeVisible();
});
test("keeps dark mode and opens the command palette", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("arena-theme", "light"));
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Toggle color theme" }),
  ).toHaveCount(0);
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Learning roadmaps" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Learning roadmaps" }),
  ).toBeVisible();
});

test("starts the beginner sample, exposes four languages and supports mobile panes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("link", { name: "Try your first problem" }).click();
  await expect(
    page.getByRole("heading", { name: "Signal Pair" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Output", exact: true }).click();
  await expect(page.getByLabel("Custom input")).toHaveValue("5 6 1 5 3 3 7");
  await page.getByRole("button", { name: "Run sample demo" }).click();
  await expect(page.getByText("Sample output")).toBeVisible();
  await expect(page.locator(".sample-run pre")).toHaveText("2");
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await expect(
    page.getByLabel("Programming language").locator("option"),
  ).toHaveText(["C", "C++", "Java", "Python"]);
  await page.getByLabel("Programming language").selectOption("java");
  await expect(page.locator(".monaco-editor")).toBeVisible();
  await expect(page.getByLabel("Editor theme")).toHaveCount(0);
});

test("shows 100 problems and an always-available practice round", async ({
  page,
}) => {
  await page.goto("/problems");
  await expect(
    page.getByText("Explore 100 original challenges", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Search problems").fill("Flood Threshold");
  await expect(
    page.getByRole("link", { name: "Flood Threshold" }),
  ).toBeVisible();
  await page.goto("/contests");
  await page.getByRole("link", { name: /Signal Sprint/ }).click();
  await expect(
    page.getByRole("heading", { name: "Signal Sprint" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Monsoon Gauge/ })).toBeVisible();
});
