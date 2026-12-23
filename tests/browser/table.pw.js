import { test as base, expect } from "@playwright/test";
import setup from "./setup.js";

const test = base.extend({
  isolatedSite: [
    async ({ page, baseURL }, use) => {
      const teardown = await setup();
      try {
        await page.route("**/*", (route) => {
          return new URL(route.request().url()).origin === baseURL
            ? route.continue()
            : route.abort();
        });
        await use();
      } finally {
        await teardown();
      }
    },
    { auto: true },
  ],
});

test("saves table edits across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const header = field.locator("thead input").first();
  const cell = field.locator("tbody .k-table-cell [contenteditable=true]").first();

  await expect(header).toHaveValue("Name");
  await expect(cell).toContainText("First");
  await header.fill("Updated name");
  await cell.fill("Updated value");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(header).toHaveValue("Updated name");
  await expect(cell).toContainText("Updated value");
});

test("moves a column and its cells across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header");
  const headerInputs = headers.locator("input");
  const rows = field.locator("tbody tr");
  const firstRow = rows.nth(0).locator(".k-table-cell [contenteditable=true]");
  const secondRow = rows.nth(1).locator(".k-table-cell [contenteditable=true]");

  await expect(headerInputs.nth(0)).toHaveValue("Name");
  await expect(headerInputs.nth(1)).toHaveValue("Description");
  await expect(firstRow).toHaveText(["First", "Details"]);
  await expect(secondRow).toHaveText(["Second", "More details"]);

  const handle = headers.nth(0).locator(".k-table-sort-handle");
  await headers.nth(0).hover();
  const start = await handle.boundingBox();
  const target = await headers.nth(1).boundingBox();
  expect(start).not.toBeNull();
  expect(target).not.toBeNull();

  const startX = start.x + start.width / 2;
  const startY = start.y + start.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 15, startY, { steps: 5 });
  await expect(field.locator(".k-table-column-ghost-outline")).toBeVisible();
  await page.mouse.move(target.x + target.width * 0.8, startY, { steps: 20 });
  await page.mouse.up();

  await expect(headerInputs.nth(0)).toHaveValue("Description");
  await expect(headerInputs.nth(1)).toHaveValue("Name");
  await expect(firstRow).toHaveText(["Details", "First"]);
  await expect(secondRow).toHaveText(["More details", "Second"]);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(headerInputs.nth(0)).toHaveValue("Description");
  await expect(headerInputs.nth(1)).toHaveValue("Name");
  await expect(firstRow).toHaveText(["Details", "First"]);
  await expect(secondRow).toHaveText(["More details", "Second"]);
});

test("moves a row across a Panel reload", async ({ page }) => {
  await page.goto("/panel/pages/example");

  const field = page.locator(".k-table-field");
  const headers = field.locator("thead .k-table-header input");
  const rows = field.locator("tbody tr");
  const firstRow = rows.nth(0).locator(".k-table-cell [contenteditable=true]");
  const secondRow = rows.nth(1).locator(".k-table-cell [contenteditable=true]");

  await expect(rows).toHaveCount(2);
  await expect(headers.nth(0)).toHaveValue("Name");
  await expect(headers.nth(1)).toHaveValue("Description");
  await expect(firstRow).toHaveText(["First", "Details"]);
  await expect(secondRow).toHaveText(["Second", "More details"]);

  const handle = rows.nth(0).locator(".k-table-sort-handle");
  await rows.nth(0).hover();
  const start = await handle.boundingBox();
  const target = await rows.nth(1).boundingBox();
  expect(start).not.toBeNull();
  expect(target).not.toBeNull();

  const startX = start.x + start.width / 2;
  const startY = start.y + start.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX, startY + 15, { steps: 5 });
  await expect(field.locator(".k-table-row-ghost-outline")).toBeVisible();
  await page.mouse.move(startX, target.y + target.height * 0.8, { steps: 20 });
  await page.mouse.up();

  await expect(firstRow).toHaveText(["Second", "More details"]);
  await expect(secondRow).toHaveText(["First", "Details"]);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await page.reload();

  await expect(headers.nth(0)).toHaveValue("Name");
  await expect(headers.nth(1)).toHaveValue("Description");
  await expect(firstRow).toHaveText(["Second", "More details"]);
  await expect(secondRow).toHaveText(["First", "Details"]);
});
