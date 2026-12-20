import { describe, expect, it } from "vitest";
import { checkGuidance } from "./check-guidance";
import {
  addExplanationToRun,
  applySavedResult,
  latestResponseIsBaseline,
  savedComparison,
} from "./saved-result";
import type { DashboardEndpoint } from "./dashboard-types";

const failedRun = {
  id: "run-1",
  targetUrl: "/api/demo/products/v2",
  baselineSourceUrl: "/api/demo/products/v1",
  status: "FAIL" as const,
  createdAt: new Date("2026-09-10T00:00:00Z"),
  responseBody: { price: "10" },
  detectedSchema: { price: "string" },
  diff: [
    {
      type: "TYPE_CHANGED",
      path: "price",
      from: "number",
      to: "string",
      severity: "breaking",
    },
  ],
  errorMessage: null,
  aiExplanation: null,
};
const endpoint: DashboardEndpoint = {
  id: "endpoint-1",
  name: "Products",
  method: "GET",
  url: "/api/demo/products/v2",
  baselineExample: { price: 10 },
  baselineSchema: { price: "number" },
  baselineSourceUrl: "/api/demo/products/v1",
  testRuns: [failedRun],
};

describe("savedComparison", () => {
  it("keeps field order and counts both severities for the same run", () => {
    const diff = [
      ...failedRun.diff,
      { type: "MISSING_FIELD", path: "title", severity: "breaking" },
      { type: "NEW_FIELD", path: "name", severity: "info" },
    ];
    expect(savedComparison({ ...failedRun, diff })).toEqual({
      diffs: diff,
      breaking: 2,
      info: 1,
    });
  });

  it("distinguishes a clean comparison from an incomplete check", () => {
    const run = { ...failedRun, diff: [] };
    expect(savedComparison({ ...run, status: "PASS" })).toEqual({
      diffs: [],
      breaking: 0,
      info: 0,
    });
    expect(savedComparison({ ...run, status: "BASELINE_CREATED" })).toBeNull();
    expect(savedComparison({ ...run, status: "ERROR" })).toBeNull();
  });

  it("does not show partial counts if any stored change is unreadable", () => {
    const change = failedRun.diff[0];
    for (const invalid of [
      null,
      { ...change, to: null },
      { ...change, path: 1 },
    ]) {
      expect(
        savedComparison({ ...failedRun, diff: [change, invalid] }),
      ).toBeNull();
    }
  });
});

describe("saved dashboard results", () => {
  it("keeps the recorded baseline separate from the current one", () => {
    const testRun = {
      ...failedRun,
      createdAt: failedRun.createdAt.toISOString(),
    };
    const saved = applySavedResult(endpoint, "run", { endpoint, testRun });
    expect(saved.testRuns[0].baselineSourceUrl).toBe("/api/demo/products/v1");

    const legacy = applySavedResult(endpoint, "run", {
      endpoint,
      testRun: { ...testRun, baselineSourceUrl: undefined },
    });
    expect(legacy.testRuns[0].baselineSourceUrl).toBeNull();
    expect(() =>
      applySavedResult(endpoint, "run", {
        endpoint,
        testRun: { ...testRun, baselineSourceUrl: 123 },
      }),
    ).toThrow("Invalid saved check");
  });

  it("preserves the recorded target and baseline when configuration is saved", () => {
    const result = applySavedResult(endpoint, "save", {
      endpoint: {
        id: endpoint.id,
        name: "Renamed",
        method: "GET",
        url: "/api/demo/products/v1",
      },
    });
    expect(result.url).toBe("/api/demo/products/v1");
    expect(result.testRuns[0].targetUrl).toBe("/api/demo/products/v2");
    expect(result.baselineExample).toEqual({ price: 10 });
    expect(result.baselineSourceUrl).toBe("/api/demo/products/v1");
    expect(endpoint.url).toBe("/api/demo/products/v2");
  });

  it("accepts the saved baseline without changing the old failure", () => {
    const result = applySavedResult(endpoint, "accept", {
      endpoint: {
        id: endpoint.id,
        baselineExample: failedRun.responseBody,
        baselineSchema: failedRun.detectedSchema,
        baselineSourceUrl: failedRun.targetUrl,
      },
    });
    expect(result.baselineExample).toEqual({ price: "10" });
    expect(result.baselineSourceUrl).toBe(failedRun.targetUrl);
    expect(result.testRuns[0].baselineSourceUrl).toBe("/api/demo/products/v1");
    expect(result.testRuns[0].status).toBe("FAIL");
    expect(result.testRuns[0].diff).toEqual(failedRun.diff);
    expect(latestResponseIsBaseline(result)).toBe(true);
  });

  it("recognises the saved response after reload, even with a different next target", () => {
    const reloaded = {
      ...endpoint,
      url: "/api/demo/products/v1",
      baselineSourceUrl: failedRun.targetUrl,
      baselineExample: { id: 1, price: "10" },
      baselineSchema: { id: "number", price: "string" },
      testRuns: [
        {
          ...failedRun,
          responseBody: { price: "10", id: 1 },
          detectedSchema: { price: "string", id: "number" },
        },
      ],
    };
    expect(latestResponseIsBaseline(reloaded)).toBe(true);
    for (const change of [
      { baselineSourceUrl: endpoint.baselineSourceUrl },
      { baselineExample: { id: 2, price: "10" } },
      { baselineSchema: endpoint.baselineSchema },
    ]) {
      expect(latestResponseIsBaseline({ ...reloaded, ...change })).toBe(false);
    }
  });

  it("does not mistake a matching URL, an error or a clean rerun for acceptance", () => {
    const sameUrl = { ...endpoint, baselineSourceUrl: failedRun.targetUrl };
    expect(latestResponseIsBaseline(sameUrl)).toBe(false);
    expect(latestResponseIsBaseline({ ...sameUrl, testRuns: [] })).toBe(false);
    const matching = {
      ...sameUrl,
      baselineExample: failedRun.responseBody,
      baselineSchema: failedRun.detectedSchema,
    };
    expect(
      latestResponseIsBaseline({
        ...matching,
        testRuns: [{ ...failedRun, status: "ERROR" }],
      }),
    ).toBe(false);
    expect(
      latestResponseIsBaseline({
        ...matching,
        testRuns: [{ ...failedRun, status: "PASS", diff: [] }],
      }),
    ).toBe(false);
  });

  it("recognises accepted informational changes, but respects list order", () => {
    const run = {
      ...failedRun,
      status: "PASS" as const,
      diff: [{ type: "NEW_FIELD", path: "tags", severity: "info" }],
      responseBody: { tags: ["a", "b"] },
      detectedSchema: { tags: ["string"] },
    };
    const accepted = {
      ...endpoint,
      baselineSourceUrl: run.targetUrl,
      baselineSchema: run.detectedSchema,
      baselineExample: { tags: ["a", "b"] },
      testRuns: [run],
    };
    expect(latestResponseIsBaseline(accepted)).toBe(true);
    expect(
      latestResponseIsBaseline({
        ...accepted,
        baselineExample: { tags: ["b", "a"] },
      }),
    ).toBe(false);
  });

  it("clears the old source when accepting a legacy run with no recorded target", () => {
    const result = applySavedResult(endpoint, "accept", {
      endpoint: {
        id: endpoint.id,
        baselineExample: failedRun.responseBody,
        baselineSchema: failedRun.detectedSchema,
        baselineSourceUrl: null,
      },
    });
    expect(result.baselineSourceUrl).toBeNull();
    expect(result.url).toBe(endpoint.url);
  });

  it("shows a persisted error as the latest check and retains earlier history", () => {
    const result = applySavedResult(endpoint, "run", {
      endpoint,
      testRun: {
        id: "error-run",
        targetUrl: endpoint.url,
        status: "ERROR",
        createdAt: "2026-09-10T01:00:00Z",
        errorMessage: "Endpoint request timed out",
        responseBody: null,
        detectedSchema: null,
        diff: null,
      },
    });
    expect(result.testRuns.map((run) => run.status)).toEqual(["ERROR", "FAIL"]);
    expect(result.testRuns[0].createdAt).toEqual(
      new Date("2026-09-10T01:00:00Z"),
    );
    expect(result.testRuns[0].responseBody).toBeNull();
    expect(result.baselineExample).toEqual(endpoint.baselineExample);
  });

  it("keeps five distinct saved runs and does not duplicate a repeated response", () => {
    const fullHistory = {
      ...endpoint,
      testRuns: Array.from({ length: 5 }, (_, i) => ({
        ...failedRun,
        id: `run-${i}`,
      })),
    };
    const result = applySavedResult(fullHistory, "run", {
      endpoint,
      testRun: {
        ...failedRun,
        id: "run-0",
        createdAt: failedRun.createdAt.toISOString(),
      },
    });
    expect(result.testRuns.map((run) => run.id)).toEqual([
      "run-0",
      "run-1",
      "run-2",
      "run-3",
      "run-4",
    ]);
  });

  it("rejects an invalid result instead of displaying an invented successful check", () => {
    expect(() =>
      applySavedResult(endpoint, "run", {
        endpoint,
        testRun: { status: "PASS" },
      }),
    ).toThrow("Invalid saved check");
    expect(() =>
      applySavedResult(endpoint, "save", { endpoint: { id: "someone-else" } }),
    ).toThrow("Invalid saved endpoint");
    expect(endpoint.testRuns[0].status).toBe("FAIL");
  });

  it("rejects a non-string run status", () => {
    expect(() => {
      applySavedResult(endpoint, "run", {
        endpoint,
        testRun: {
          ...failedRun,
          createdAt: failedRun.createdAt.toISOString(),
          status: ["PASS"],
        },
      });
    }).toThrow("Invalid saved check");
  });

  it("preserves a saved AI explanation on a run", () => {
    const explanation = "Changing price may break calculations";

    const result = applySavedResult(endpoint, "run", {
      endpoint,
      testRun: {
        ...failedRun,
        createdAt: failedRun.createdAt.toISOString(),
        aiExplanation: explanation,
      },
    });

    expect(result.testRuns[0].aiExplanation).toBe(explanation);
  });

  it("adds an explanation to the matching saved run without changing its status or diffs", () => {
    const explanation = "Changing price may break calculations";

    const endpointWithTwoRuns = {
      ...endpoint,
      testRuns: [failedRun, { ...failedRun, id: "run-2" }],
    };

    const result = addExplanationToRun(
      endpointWithTwoRuns,
      "run-1",
      explanation,
    );

    expect(result.testRuns[0].aiExplanation).toBe(explanation);
    expect(result.testRuns[0].status).toBe(failedRun.status);
    expect(result.testRuns[0].diff).toEqual(failedRun.diff);

    expect(result.testRuns[1].aiExplanation).toBe(null);
  });
});

describe("check guidance", () => {
  it("distinguishes a first capture from the seeded demo", () => {
    const empty = { ...endpoint, baselineSchema: null, testRuns: [] };
    expect(checkGuidance(empty, false).label).toBe("Get started");
    expect(checkGuidance({ ...endpoint, testRuns: [] }, false).message)
      .toContain("compare v2 with the v1 baseline");
  });

  it("does not describe errors, unknown targets or external failures as expected", () => {
    const url = "https://example.com/products";
    for (const run of [
      { ...failedRun, status: "ERROR" as const },
      { ...failedRun, targetUrl: null },
      { ...failedRun, baselineSourceUrl: null },
      { ...failedRun, baselineSourceUrl: url },
      { ...failedRun, targetUrl: url },
    ]) {
      const item = { ...endpoint, url: run.targetUrl ?? endpoint.url, testRuns: [run] };
      expect(checkGuidance(item, false).message).not.toContain("expected");
    }
  });

  it("prioritises the changed target over rerunning the accepted response", () => {
    const changed = {
      ...endpoint,
      url: "/api/demo/products/v1",
      baselineSourceUrl: failedRun.targetUrl,
    };
    const guidance = checkGuidance(changed, true);
    expect(guidance.label).toBe("Target changed");
    expect(guidance.message).toContain("compare v1 with the v2 baseline");
  });
});
