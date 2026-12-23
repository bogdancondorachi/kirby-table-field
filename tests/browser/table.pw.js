import { expect, test } from "@playwright/test";

test("saves table edits across a Panel reload", async ({ page, baseURL }) => {
  await page.route("**/*", (route) => {
    return new URL(route.request().url()).origin === baseURL
      ? route.continue()
      : route.abort();
  });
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
