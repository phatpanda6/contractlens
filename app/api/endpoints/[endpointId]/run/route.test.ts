import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
import { demoProductV1, demoProductV2 } from "@/lib/contractlens/demo-data";

const prismaMocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  createTestRun: vi.fn(),
  updateEndpoint: vi.fn(),
}));

const fetchMock = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    endpoint: {
      findUnique: prismaMocks.findUnique,
      update: prismaMocks.updateEndpoint,
    },
    testRun: {
      create: prismaMocks.createTestRun,
    },
  },
}));

describe("POST /api/endpoints/[endpointId]/run", () => {
  const endpoint = {
    id: "endpoint-1",
    method: "GET",
    url: "/api/demo/products/v1",
    baselineSourceUrl: "/api/demo/products/v1",
    baselineSchema: {
      id: "string",
      title: "string",
      price: "number",
      inStock: "boolean",
    },
  };

  function runCheck() {
    const request = new Request(
      "http://localhost:3000/api/endpoints/endpoint-1/run",
      { method: "POST" },
    );
    return POST(request, {
      params: Promise.resolve({ endpointId: endpoint.id }),
    });
  }

  beforeEach(() => {
    prismaMocks.findUnique.mockReset();
    prismaMocks.createTestRun.mockReset();
    prismaMocks.updateEndpoint.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(() => {});
    prismaMocks.findUnique.mockResolvedValue(endpoint);
    prismaMocks.createTestRun.mockImplementation(({ data }) => ({
      id: "run-1",
      ...data,
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function expectCompleted(status: string, diffCount: number) {
    expect(prismaMocks.createTestRun).toHaveBeenCalledOnce();
    expect(console.info).toHaveBeenCalledOnce();
    expect(console.info).toHaveBeenCalledWith({
      event: "endpoint_run_completed",
      runId: "run-1",
      endpointId: endpoint.id,
      status,
      durationMs: expect.any(Number),
      diffCount,
    });
  }

  it("returns 404 without starting a check for a missing endpoint", async () => {
    prismaMocks.findUnique.mockResolvedValue(null);

    const response = await runCheck();

    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prismaMocks.createTestRun).not.toHaveBeenCalled();
    expect(console.info).not.toHaveBeenCalled();
  });

  it("saves the first response as the baseline and returns the updated endpoint", async () => {
    prismaMocks.findUnique.mockResolvedValue({
      ...endpoint,
      baselineSchema: null,
    });
    const updated = {
      ...endpoint,
      baselineExample: demoProductV1,
      baselineSourceUrl: endpoint.url,
    };
    prismaMocks.updateEndpoint.mockResolvedValue(updated);
    fetchMock.mockResolvedValue(Response.json(demoProductV1));

    const response = await runCheck();

    expect(prismaMocks.updateEndpoint).toHaveBeenCalledWith({
      where: { id: endpoint.id },
      data: {
        baselineSourceUrl: endpoint.url,
        baselineExample: demoProductV1,
        baselineSchema: endpoint.baselineSchema,
      },
    });
    expect(await response.json()).toEqual({
      endpoint: updated,
      testRun: {
        id: "run-1",
        endpointId: endpoint.id,
        targetUrl: endpoint.url,
        baselineSourceUrl: null,
        status: "BASELINE_CREATED",
        responseBody: demoProductV1,
        detectedSchema: endpoint.baselineSchema,
        diff: [],
      },
    });
    expectCompleted("BASELINE_CREATED", 0);
  });

  it("records a PASS for an added field in a +json response", async () => {
    const latest = { ...demoProductV1, brand: "Nike" };
    fetchMock.mockResolvedValue(
      Response.json(latest, {
        headers: {
          "content-type": "application/vnd.product+json; charset=utf-8",
        },
      }),
    );

    const response = await runCheck();

    expect(await response.json()).toEqual({
      endpoint,
      testRun: {
        id: "run-1",
        endpointId: endpoint.id,
        targetUrl: endpoint.url,
        baselineSourceUrl: endpoint.baselineSourceUrl,
        status: "PASS",
        responseBody: latest,
        detectedSchema: { ...endpoint.baselineSchema, brand: "string" },
        diff: [{ type: "NEW_FIELD", path: "brand", severity: "info" }],
      },
    });
    expect(prismaMocks.updateEndpoint).not.toHaveBeenCalled();
    expectCompleted("PASS", 1);
  });

  it("persists FAIL when the latest response contains breaking schema changes", async () => {
    prismaMocks.findUnique.mockResolvedValue({
      ...endpoint,
      url: "/api/demo/products/v2",
    });
    fetchMock.mockResolvedValue(Response.json(demoProductV2));

    await runCheck();

    expect(prismaMocks.createTestRun).toHaveBeenCalledWith({
      data: expect.objectContaining({
        endpointId: "endpoint-1",
        status: "FAIL",
        targetUrl: "/api/demo/products/v2",
        baselineSourceUrl: "/api/demo/products/v1",
        diff: [
          {
            type: "MISSING_FIELD",
            path: "title",
            severity: "breaking",
          },
          {
            type: "TYPE_CHANGED",
            path: "price",
            severity: "breaking",
            from: "number",
            to: "string",
          },
          {
            type: "NEW_FIELD",
            path: "name",
            severity: "info",
          },
        ],
      }),
    });
    expect(prismaMocks.updateEndpoint).not.toHaveBeenCalled();
    expectCompleted("FAIL", 3);
  });

  it("does not guess a legacy baseline source from the target", async () => {
    prismaMocks.findUnique.mockResolvedValue({
      ...endpoint,
      baselineSourceUrl: null,
    });
    fetchMock.mockResolvedValue(Response.json(demoProductV1));

    const response = await runCheck();
    expect((await response.json()).testRun).toMatchObject({
      status: "PASS",
      baselineSourceUrl: null,
      targetUrl: endpoint.url,
    });
  });

  it.each([
    ["Endpoint returned HTTP 503", () => new Response(null, { status: 503 })],
    [
      "Expected JSON but received text/plain",
      () => new Response("text", { headers: { "content-type": "text/plain" } }),
    ],
    [
      "Expected JSON but received no Content-Type header",
      () => new Response(null),
    ],
    [
      "Endpoint response was not valid JSON",
      () =>
        new Response("bad", {
          headers: { "content-type": "application/json" },
        }),
    ],
    [
      "Endpoint response was too large",
      () => Response.json({}, { headers: { "content-length": "1048577" } }),
    ],
    [
      "Endpoint response could not be read",
      () =>
        new Response(
          new ReadableStream({
            start(c) {
              c.error(new Error("read"));
            },
          }),
          { headers: { "content-type": "application/json" } },
        ),
    ],
    [
      "Endpoint request timed out",
      () => Promise.reject(new DOMException("timeout", "TimeoutError")),
    ],
    [
      "Endpoint request failed",
      () => Promise.reject(new Error("Network unavailable")),
    ],
  ] as const)("records one ERROR: %s", async (errorMessage, fetchResponse) => {
    fetchMock.mockImplementation(fetchResponse);

    const response = await runCheck();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      endpoint,
      testRun: {
        id: "run-1",
        endpointId: endpoint.id,
        targetUrl: endpoint.url,
        baselineSourceUrl: null,
        status: "ERROR",
        errorMessage,
      },
    });
    expect(prismaMocks.updateEndpoint).not.toHaveBeenCalled();
    expectCompleted("ERROR", 0);
  });

  it("rejects a stored external URL without fetching in hosted demo mode", async () => {
    vi.stubEnv("HOSTED_DEMO_MODE", "true");
    const url = "https://api.example.com/products";
    prismaMocks.findUnique.mockResolvedValue({
      ...endpoint,
      url,
      baselineSchema: null,
    });

    await runCheck();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prismaMocks.updateEndpoint).not.toHaveBeenCalled();
    expect(prismaMocks.createTestRun).toHaveBeenCalledWith({
      data: {
        endpointId: endpoint.id,
        targetUrl: url,
        baselineSourceUrl: null,
        status: "ERROR",
        errorMessage:
          "Hosted demo only allows approved ContractLens demo endpoints",
      },
    });
    expectCompleted("ERROR", 0);
  });

  it("returns 500 without logging completion if the error record cannot be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));
    prismaMocks.createTestRun.mockRejectedValue(
      new Error("Database unavailable"),
    );

    const response = await runCheck();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Failed to run endpoint check",
    });
    expect(console.info).not.toHaveBeenCalled();
    expect(prismaMocks.createTestRun).toHaveBeenCalledOnce();
  });
});
