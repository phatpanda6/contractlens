import type { Endpoint, Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  inferSchema,
  compareSchemas,
  type JsonSchemaShape,
  type SchemaDiff,
} from "@/lib/contractlens";
import {
  readResponseBodyWithLimit,
  ResponseBodyTooLargeError,
} from "@/lib/http/read-response-body-with-limit";
import {
  EndpointFetchPolicyError,
  fetchEndpointWithValidatedRedirects,
} from "@/lib/http/fetch-endpoint-with-validated-redirects";

const MAX_RESPONSE_BYTES = 1_048_576;

type RunResult =
  | { status: "ERROR"; errorMessage: string }
  | {
      status: "BASELINE_CREATED" | "PASS" | "FAIL";
      responseBody: Prisma.InputJsonValue;
      detectedSchema: JsonSchemaShape;
      diff: SchemaDiff[];
    };

async function checkEndpoint(
  endpoint: Endpoint,
  requestUrl: string,
): Promise<RunResult> {
  let response: Response;
  try {
    response = await fetchEndpointWithValidatedRedirects(
      endpoint.url,
      requestUrl,
      {
        method: endpoint.method,
        signal: AbortSignal.timeout(5_000),
      },
    );
  } catch (error) {
    if (error instanceof EndpointFetchPolicyError) {
      return { status: "ERROR", errorMessage: error.message };
    }
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    return {
      status: "ERROR",
      errorMessage: timedOut
        ? "Endpoint request timed out"
        : "Endpoint request failed",
    };
  }

  if (!response.ok) {
    return {
      status: "ERROR",
      errorMessage: `Endpoint returned HTTP ${response.status}`,
    };
  }

  const contentType = response.headers.get("content-type");
  const mediaType = contentType?.split(";")[0].trim().toLowerCase();
  if (mediaType !== "application/json" && !mediaType?.endsWith("+json")) {
    return {
      status: "ERROR",
      errorMessage: `Expected JSON but received ${contentType ?? "no Content-Type header"}`,
    };
  }

  let responseBody;
  try {
    const text = await readResponseBodyWithLimit(response, MAX_RESPONSE_BYTES);
    responseBody = JSON.parse(text);
  } catch (error) {
    if (error instanceof ResponseBodyTooLargeError) {
      return {
        status: "ERROR",
        errorMessage: "Endpoint response was too large",
      };
    }
    return {
      status: "ERROR",
      errorMessage:
        error instanceof SyntaxError
          ? "Endpoint response was not valid JSON"
          : "Endpoint response could not be read",
    };
  }

  const detectedSchema = inferSchema(responseBody);
  if (endpoint.baselineSchema === null) {
    return {
      status: "BASELINE_CREATED",
      responseBody,
      detectedSchema,
      diff: [],
    };
  }

  const diff = compareSchemas(
    endpoint.baselineSchema as JsonSchemaShape,
    detectedSchema,
  );
  const hasBreakingChanges = diff.some(
    (change) => change.severity === "breaking",
  );
  return {
    status: hasBreakingChanges ? "FAIL" : "PASS",
    responseBody,
    detectedSchema,
    diff,
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ endpointId: string }> },
) {
  const startedAt = Date.now();
  const { endpointId } = await context.params;
  try {
    const endpoint = await prisma.endpoint.findUnique({
      where: { id: endpointId },
    });
    if (!endpoint) {
      return Response.json({ error: "Endpoint not found" }, { status: 404 });
    }

    const result = await checkEndpoint(endpoint, request.url);
    let savedEndpoint = endpoint;
    if (result.status === "BASELINE_CREATED") {
      savedEndpoint = await prisma.endpoint.update({
        where: { id: endpoint.id },
        data: {
          baselineExample: result.responseBody,
          baselineSchema: result.detectedSchema,
          baselineSourceUrl: endpoint.url,
        },
      });
    }

    // Even an unreadable response is a completed attempt worth keeping in history.
    const testRun = await prisma.testRun.create({
      data: {
        endpointId: endpoint.id,
        targetUrl: endpoint.url,
        // Snapshot the source from the same endpoint read as the compared schema.
        baselineSourceUrl:
          result.status === "PASS" || result.status === "FAIL"
            ? endpoint.baselineSourceUrl
            : null,
        ...result,
      },
    });
    console.info({
      event: "endpoint_run_completed",
      runId: testRun.id,
      endpointId: endpoint.id,
      status: result.status,
      durationMs: Date.now() - startedAt,
      diffCount: result.status === "ERROR" ? 0 : result.diff.length,
    });

    return Response.json({ endpoint: savedEndpoint, testRun });
  } catch (error) {
    console.error("Failed to run endpoint check", error);
    return Response.json(
      { error: "Failed to run endpoint check" },
      { status: 500 },
    );
  }
}
