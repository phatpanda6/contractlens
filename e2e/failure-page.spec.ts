import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";

test.describe.configure({ mode: "serial" });

// Playwright's config only accepts the disposable contractlens_e2e database.
async function sql(statement: string) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

const breakPage = () => sql('ALTER TABLE "Project" RENAME TO "ProjectAway"');
const repairPage = () =>
  sql('ALTER TABLE IF EXISTS "ProjectAway" RENAME TO "Project"');
const hideProject = () =>
  sql(`UPDATE "Project" SET name = 'Away' WHERE name = 'Demo Project'`);
const restoreProject = () =>
  sql(`UPDATE "Project" SET name = 'Demo Project' WHERE name = 'Away'`);

test.afterEach(async () => {
  await repairPage();
  await restoreProject();
});

// Where the parts that do not depend on saved data sit on the page.
async function positions(page: Page) {
  const boxes: Record<string, number[]> = {};
  for (const part of [
    ".brand",
    ".workspace h1",
    ".endpoint-card",
    ".endpoint-buttons",
    ".comparison-card",
  ]) {
    const box = await page.locator(part).first().boundingBox();
    boxes[part] = [box!.x, box!.y, box!.width].map(Math.round);
  }
  return boxes;
}

test("explains a failed page, reports a failed retry and recovers in place", async ({
  page,
}) => {
  await breakPage();
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "This one broke on our side" }),
  ).toBeVisible();
  await expect(page.getByText("Offline", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Watch the demo" }),
  ).toHaveAttribute("href", /^https:\/\/www\.loom\.com\/share\//);

  const retry = page.getByRole("button", { name: "Try again" });
  await retry.click();
  await expect(
    page.getByText("Still not loading. Try again in a few minutes."),
  ).toBeVisible();
  await expect(retry).toBeFocused();
  const before = await positions(page);

  await repairPage();
  await retry.click();
  await expect(
    page.getByRole("heading", { name: "Catch breaking API changes." }),
  ).toBeVisible();
  await expect(page.locator("[data-cover]")).toHaveCount(0);
  await expect(page.locator("#main-content")).toBeFocused();
  expect(await positions(page)).toEqual(before);
});

test("uses the same page when the demo data is missing", async ({ page }) => {
  // Without animation the popup has nothing to wait for, so it must still go.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await hideProject();
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "The demo data isn’t here" }),
  ).toBeVisible();

  const retry = page.getByRole("button", { name: "Try again" });
  await retry.click();
  await expect(page.getByText("Still not loading.")).toBeVisible();

  await restoreProject();
  await retry.click();
  await expect(page.locator("[data-cover]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Run check" })).toBeVisible();
});
