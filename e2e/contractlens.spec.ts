import { test, expect } from "@playwright/test";
import { compareResponses } from "../lib/contractlens/compare-responses";
import { inferSchema } from "../lib/contractlens/infer-schema";

test.describe.configure({ mode: "serial" });

test("focuses nested list paths beyond the preview and clears on a new check", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const shared = { price: 1, padding: Array(230).fill(0) };
  const baseline = { ...shared, items: [{ price: 2 }, { price: 3 }] };
  const latest = { ...shared, items: [{ price: "2" }, { price: 3 }] };
  let counter = 0;
  await page.route("**/api/endpoints/*/run", async (route) => {
    const id = route.request().url().split("/").at(-2);
    const targetUrl = "/api/demo/products/v1";
    await route.fulfill({
      json: {
        endpoint: {
          id,
          baselineExample: baseline,
          baselineSchema: inferSchema(baseline),
          baselineSourceUrl: targetUrl,
        },
        testRun: {
          id: "nested-" + ++counter,
          createdAt: new Date().toISOString(),
          status: "FAIL",
          targetUrl,
          responseBody: latest,
          detectedSchema: inferSchema(latest),
          diff: compareResponses(baseline, latest).diffs,
        },
      },
    });
  });
  const run = page.getByRole("button", { name: "Run check", exact: true });
  await run.click();
  // This older API response does not identify the baseline used by the run.
  await expect(page.locator(".result-metadata dd")).toHaveText([
    "Not recorded",
    "/api/demo/products/v1",
  ]);
  const inspect = page.getByRole("button", { name: "Inspect items[].price" });
  await inspect.click();
  const matches = page.locator(".json-line[data-change]");
  await expect(matches).toHaveCount(4);
  await expect(matches.first()).toBeInViewport();
  await expect(matches.first()).toContainText('"price": 2');
  await expect(page.locator(".match-note").first()).toContainText(
    "2 occurrences",
  );
  await page.getByRole("radio", { name: "Response" }).press("ArrowRight");
  await expect(matches).toHaveCount(2);
  await expect(matches.last()).toContainText("number|string");
  await run.click();
  await expect(inspect).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".inspection")).toBeHidden();
});

test("loads the ContractLens dashboard", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: "Catch breaking API changes.",
      level: 1,
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Endpoint URL")).toBeHidden();
  await expect(
    page.getByRole("region", { name: "Saved baseline response", exact: true }),
  ).toBeVisible();
  await expect(page.locator("#endpoint-choice-guidance")).toContainText(
    "Next check: v1 baseline → v1 target",
  );
});

test("keeps editor fields stable during version saves and reveals the full guide", async ({
  page,
}) => {
  await page.goto("/");
  const edit = page.getByRole("button", { name: "Edit endpoint" });
  await edit.click();
  const widths = () =>
    page
      .locator(".field input")
      .evaluateAll((inputs) =>
        inputs.map((input) => input.getBoundingClientRect().width),
      );
  const initial = await widths();
  expect(initial).toHaveLength(2);
  for (const version of [2, 1]) {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      "**/api/endpoints/*",
      async (route) => {
        await pending;
        const id = route.request().url().split("/").pop();
        await route.fulfill({
          json: {
            endpoint: { id, method: "GET", ...route.request().postDataJSON() },
          },
        });
      },
      { times: 1 },
    );
    await page.getByRole("button", { name: "Version " + version }).click();
    try {
      await expect(edit).toBeDisabled();
      expect(await widths()).toEqual(initial);
    } finally {
      release();
    }
    await expect(edit).toBeEnabled();
    expect(await widths()).toEqual(initial);
  }
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(edit).toBeFocused();
  await expect(page.getByLabel("Endpoint name")).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "How it works" }).click();
  await expect(page.locator(".how-it-works-body")).toBeInViewport({ ratio: 1 });
  await page.locator("#how-it-works summary").press("Enter");
  await expect(page.locator(".how-it-works-body")).toBeHidden();
});

test("requires endpoint changes to be saved before running a check", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Edit endpoint" }).click();
  const urlInput = page.getByLabel("Endpoint URL");
  const currentUrl = await urlInput.inputValue();
  await urlInput.fill(`${currentUrl} `);
  const runButton = page.getByRole("button", {
    name: "Run check",
    exact: true,
  });
  await expect(runButton).toBeDisabled();
  await expect(page.getByRole("button", { name: "Version 2" })).toBeDisabled();
  const unsavedMessage = page.getByText(
    "Save your changes before running a check.",
  );
  await expect(unsavedMessage).toBeVisible();
  await page.getByRole("button", { name: "Save endpoint" }).click();
  await expect(urlInput).toHaveValue(currentUrl);
  await expect(runButton).toBeEnabled();
  await expect(unsavedMessage).toBeHidden();
});

test("keeps recorded targets truthful through edits, reload, baseline acceptance and a passing rerun", async ({
  page,
}) => {
  await page.goto("/");
  const runButton = page.getByRole("button", {
    name: "Run check",
    exact: true,
  });
  const result = page.locator(".comparison-card");
  const sources = result.locator(".run-sources dd");
  const v1 = "/api/demo/products/v1";
  const v2 = "/api/demo/products/v2";
  const changes = page.getByRole("region", {
    name: "Detected changes",
    exact: true,
  });
  const history = page
    .getByRole("region", { name: "Recent checks", exact: true })
    .getByRole("listitem");
  const guidance = page
    .getByRole("region", { name: "Endpoint configuration" })
    .locator("#endpoint-choice-guidance");
  const baselineTag = page
    .locator(".endpoint-shortcuts button")
    .filter({ hasText: "Baseline" });
  await expect(baselineTag).toContainText("Version 1");
  const warning = result.locator(".eyebrow").filter({ hasText: "Different target" });
  const preview = guidance.locator("strong");
  await expect(preview).toHaveText("Next check: v1 baseline → v1 target");

  await runButton.click();
  await expect(result.getByText("Pass", { exact: true })).toBeVisible();
  await expect(guidance).toContainText("Try v2 to see changes.");
  await expect(sources).toHaveText([v1, v1]);

  await page.setViewportSize({ width: 390, height: 844 });
  const change = page.getByRole("button", { name: "Change baseline" });
  const resultTop = () => result.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const beforeSwitch = await resultTop();
  await change.click();
  await expect(page.getByRole("button", { name: "Set v2 as baseline" })).toBeVisible();
  expect(await resultTop()).toBe(beforeSwitch);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(preview).toHaveText("Next check: v1 baseline → v1 target");
  await change.click();
  await page.getByRole("button", { name: "Set v2 as baseline" }).click();
  await expect(preview).toHaveText("Next check: v2 baseline → v1 target");
  await page.reload();
  await expect(preview).toHaveText("Next check: v2 baseline → v1 target");
  await expect(result.locator(".eyebrow")).toContainText("Previous baseline");
  await expect(sources).toHaveText([v1, v1]);
  await expect(history).toHaveCount(1);
  await change.click();
  await page.getByRole("button", { name: "Set v1 as baseline" }).click();
  await expect(preview).toHaveText("Next check: v1 baseline → v1 target");

  const baselineSource = page
    .getByRole("region", { name: "Saved baseline response", exact: true })
    .locator(".json-source");
  const latestSource = page
    .getByRole("region", { name: "Latest checked response", exact: true })
    .locator(".json-source");
  await expect(baselineSource).toHaveText(
    "Captured from /api/demo/products/v1",
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Version 2" }).click();
  await expect(runButton).toBeEnabled();
  await expect(page.getByRole("button", { name: "Version 2" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(baselineSource).toHaveText(
    "Captured from /api/demo/products/v1",
  );
  await expect(latestSource).toHaveText("Checked /api/demo/products/v1");
  await expect(sources).toHaveText([v1, v1]);
  await expect(preview).toHaveText("Next check: v1 baseline → v2 target");
  await expect(warning).toBeVisible();
  await expect(baselineTag).toHaveAttribute("aria-pressed", "false");
  await expect(preview).toBeInViewport({ ratio: 1 });
  await expect(result.getByText("Pass", { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.reload();
  await expect(warning).toBeVisible();
  await runButton.click();
  await expect(result.getByText("Fail", { exact: true })).toBeVisible();
  await expect(warning).toBeHidden();
  await expect(guidance).toContainText("Expected demo failure.");
  await expect(baselineSource).toHaveText(
    "Captured from /api/demo/products/v1",
  );
  await expect(latestSource).toHaveText("Checked /api/demo/products/v2");
  await expect(sources).toHaveText([v1, v2]);
  await expect(
    changes.getByText("3 changes found", { exact: true }),
  ).toBeVisible();
  await expect(
    changes.getByRole("row", { name: /title.*Missing.*Breaking/ }),
  ).toBeVisible();
  await expect(
    changes.getByRole("row", { name: /price.*number.*string.*Breaking/ }),
  ).toBeVisible();
  await expect(
    changes.getByRole("row", { name: /name.*Absent.*Added.*Informational/ }),
  ).toBeVisible();
  await expect(changes.getByRole("row")).toHaveCount(4);
  await expect(changes.getByRole("row").last()).toBeInViewport({ ratio: 1 });
  const before = result.locator('[data-change="removed"]');
  const after = result.locator('[data-change="added"]');
  await expect(before).toHaveCount(2);
  await expect(after).toHaveCount(2);
  await expect(before.filter({ hasText: '"title":' })).toBeVisible();
  await expect(after.filter({ hasText: '"name":' })).toBeVisible();
  const oldPrice = before.filter({ hasText: '"price":' });
  const newPrice = after.filter({ hasText: '"price":' });
  await expect(oldPrice).toContainText('"price": 89.99');
  await expect(newPrice).toContainText('"price": "89.99"');
  const inspectPrice = changes.getByRole("button", { name: "Inspect price" });
  await inspectPrice.press("Enter");
  await expect(page.locator("#response-heading")).toBeFocused();
  await expect(before).toHaveCount(1);
  await expect(after).toHaveCount(1);
  await page.getByRole("radio", { name: "Response" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(oldPrice).toContainText('"price": "number"');
  await expect(newPrice).toContainText('"price": "string"');
  await expect(inspectPrice).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(inspectPrice).toBeFocused();
  await expect(before).toHaveCount(2);
  await changes.getByRole("button", { name: "Inspect title" }).click();
  await expect(after).toHaveCount(0);
  await expect(
    result.getByText("Not present in the latest check"),
  ).toBeVisible();
  await result.getByRole("button", { name: "Clear focus" }).click();
  await changes.getByRole("button", { name: "Inspect name" }).click();
  await expect(before).toHaveCount(0);
  await expect(result.getByText("Not present in the baseline")).toBeVisible();

  await page.reload();
  await expect(result.getByText("Fail", { exact: true })).toBeVisible();
  await expect(history.nth(0).getByText("Fail", { exact: true })).toBeVisible();

  await expect(baselineSource).toHaveText(
    "Captured from /api/demo/products/v1",
  );
  await expect(latestSource).toHaveText("Checked /api/demo/products/v2");

  // A stale result must not be accepted while looking at a different target.
  await page.getByRole("button", { name: "Version 1" }).click();
  await expect(warning).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Accept as new baseline" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Version 2" }).click();
  await expect(warning).toBeHidden();
  await inspectPrice.click();
  await page.getByRole("button", { name: "Accept as new baseline" }).click();
  await expect(inspectPrice).toHaveCount(0);
  await expect(result.getByRole("button", { name: "Clear focus" })).toHaveCount(
    0,
  );
  await expect(preview).toHaveText("Next check: v2 baseline → v2 target");
  await expect(sources).toHaveText([v1, v2]);
  await expect(result.locator("[data-change]")).toHaveCount(0);
  await expect(result.getByText("Fail", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Saved baseline response", exact: true }),
  ).toContainText('"name"');

  await expect(baselineSource).toHaveText(
    "Captured from /api/demo/products/v2",
  );
  await page.reload();
  await expect(baselineSource).toHaveText(
    "Captured from /api/demo/products/v2",
  );
  await expect(preview).toHaveText("Next check: v2 baseline → v2 target");
  await expect(sources).toHaveText([v1, v2]);
  await expect(baselineTag).toContainText("Version 2");
  await expect(result.getByText("Fail", { exact: true })).toBeVisible();
  await expect(result.locator(".eyebrow")).toContainText("Previous baseline");
  await expect(result.getByText("Baseline accepted")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Accept as new baseline" }),
  ).toHaveCount(0);
  await expect(history).toHaveCount(2);
  await result.getByRole("link", { name: "Back to check controls" }).click();
  await expect(runButton).toBeInViewport();
  await runButton.click();
  await expect(result.getByText("Pass", { exact: true })).toBeVisible();
  await expect(result.locator(".result-header")).toHaveCount(1);
  await expect(result.getByText("Fail", { exact: true })).toHaveCount(0);
  await expect(guidance).toContainText("Try v1 to see changes.");
  await expect(result.getByText("Baseline accepted")).toBeHidden();
  await expect(
    changes.getByText("0 changes found", { exact: true }),
  ).toBeVisible();
  await expect(
    changes.getByText("No schema changes detected.", { exact: true }),
  ).toBeVisible();
  await expect(history.nth(0).getByText("Pass", { exact: true })).toBeVisible();
  await expect(history.nth(1).getByText("Fail", { exact: true })).toBeVisible();
  await expect(sources).toHaveText([v2, v2]);
  await expect(history.nth(1).locator("dd")).toHaveText(["v1", "v2"]);
  await page.reload();
  await expect(sources).toHaveText([v2, v2]);
  await expect(history.nth(1).locator("dd")).toHaveText(["v1", "v2"]);
});

test("copies JSON for the selected view without copying line numbers", async ({
  page,
}) => {
  // Keep the test away from the system clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) =>
          sessionStorage.setItem("copied", text),
      },
    });
  });
  await page.goto("/");
  for (const view of ["Response", "Schema"]) {
    await page.getByRole("radio", { name: view }).focus();
    await page.keyboard.press("Space");
    const copy = page.getByRole("button", {
      name: `Copy Saved baseline ${view.toLowerCase()} JSON`,
    });
    await copy.click();
    await expect(copy).toContainText("Copied");
    const json = await page.evaluate(() => sessionStorage.getItem("copied"));
    expect(JSON.parse(json!).price).toBe(
      view === "Response" ? "89.99" : "string",
    );
  }
});

test("shows the server validation message when endpoint save is rejected", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Edit endpoint" }).click();
  const urlInput = page.getByLabel("Endpoint URL");
  const originalUrl = await urlInput.inputValue();
  await urlInput.fill("http://example.com");
  await page.getByRole("button", { name: "Save endpoint" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "External endpoint URL must use HTTPS",
  );
  await expect(
    page.getByRole("button", { name: "Run check", exact: true }),
  ).toBeDisabled();
  await page.reload();
  await page.getByRole("button", { name: "Edit endpoint" }).click();
  await expect(urlInput).toHaveValue(originalUrl);
});

test("coordinates controls during a slow check and recovers from a failed request", async ({
  page,
}) => {
  await page.goto("/");
  let releaseRequest!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  await page.route("**/api/endpoints/*/run", async (route) => {
    await gate;
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: '{"error":"Controlled failure"}',
    });
  });
  await page.getByRole("button", { name: "Run check", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Running…", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Edit endpoint" }),
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: "Version 1" })).toBeDisabled();
  releaseRequest();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "The endpoint check could not be completed. Please try again.",
  );
  await expect(
    page.getByRole("button", { name: "Run check", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Edit endpoint" }),
  ).toBeEnabled();
});

test("supports keyboard evidence switching and narrow screens without page overflow", async ({
  page,
}) => {
  // Smooth scrolling would move the page between the two measurements below.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const response = page.getByRole("radio", { name: "Response", exact: true });
  const schema = page.getByRole("radio", { name: "Schema", exact: true });
  await response.focus();
  await page.keyboard.press("ArrowRight");
  await expect(schema).toBeChecked();
  await expect(
    page.getByRole("region", { name: "Saved baseline schema", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Saved baseline response", exact: true }),
  ).toBeHidden();
  await page.keyboard.press("ArrowLeft");
  await expect(response).toBeChecked();
  const baseline = page.getByRole("region", {
    name: "Saved baseline response",
    exact: true,
  });
  const latest = page.getByRole("region", {
    name: "Latest checked response",
    exact: true,
  });
  const baselineBox = await baseline.boundingBox();
  const latestBox = await latest.boundingBox();
  expect(latestBox!.y).toBeGreaterThan(baselineBox!.y + baselineBox!.height);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
