import { prisma } from "@/lib/prisma";
import { inferSchema } from "@/lib/contractlens";
import { demoProductV1, demoProductV2, demoVersion } from "@/lib/contractlens/demo-data";

// Only the two built-in demo fixtures can be switched without a recorded run.
export async function PUT(
  request: Request,
  context: { params: Promise<{ endpointId: string }> },
) {
  const { endpointId } = await context.params;
  const body = await request.json().catch(() => null);
  const version = demoVersion(body?.baselineUrl);
  if (!version || !demoVersion(body?.targetUrl)) {
    return Response.json({ error: "Expected demo URLs" }, { status: 400 });
  }
  const example = version === "v2" ? demoProductV2 : demoProductV1;
  const previous = version === "v2" ? "v1" : "v2";
  try {
    // Check both saved URLs in the write itself: another visitor may have
    // changed the shared demo while the confirmation was open.
    const [endpoint] = await prisma.endpoint.updateManyAndReturn({
      where: {
        id: endpointId,
        url: body.targetUrl,
        baselineSourceUrl: `/api/demo/products/${previous}`,
      },
      data: {
        baselineExample: example,
        baselineSchema: inferSchema(example),
        baselineSourceUrl: body.baselineUrl,
      },
      select: { id: true, baselineExample: true, baselineSchema: true, baselineSourceUrl: true },
    });
    if (!endpoint) {
      return Response.json({ error: "Demo configuration changed" }, { status: 409 });
    }
    return Response.json({ endpoint });
  } catch {
    return Response.json({ error: "Could not switch demo baseline" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ endpointId: string }> },
) {
  const { endpointId } = await context.params;

  try {
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "Request body must be valid JSON" },
        { status: 400 },
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("testRunId" in body) ||
      typeof body.testRunId !== "string" ||
      body.testRunId.trim() === ""
    ) {
      return Response.json(
        { error: "testRunId must be a non-empty string" },
        { status: 400 },
      );
    }

    const testRunId = body.testRunId.trim();

    const selectedRun = await prisma.testRun.findFirst({
      where: {
        id: testRunId,
        endpointId,
      },
      select: {
        responseBody: true,
        detectedSchema: true,
        status: true,
        targetUrl: true,
      },
    });

    if (selectedRun === null) {
      return Response.json(
        { error: "Test run not found" },
        { status: 404 },
      );
    }

    if (
      (selectedRun.status !== "PASS" && selectedRun.status !== "FAIL") ||
      selectedRun.detectedSchema === null ||
      selectedRun.responseBody === null
    ) {
      return Response.json(
        { error: "This test run cannot be accepted as the new baseline" },
        { status: 409 },
      );
    }

    const updatedBaselineEndpoint = await prisma.endpoint.update({
      where: {
        id: endpointId,
      },
      data: {
        baselineExample: selectedRun.responseBody,
        baselineSchema: selectedRun.detectedSchema,
        baselineSourceUrl: selectedRun.targetUrl,
      },
      select: {
        id: true,
        baselineExample: true,
        baselineSchema: true,
        baselineSourceUrl: true,
      },
    });

    return Response.json({
      endpoint: updatedBaselineEndpoint,
    });
  } catch (error) {
    console.error("Failed to update baseline", error);
    return Response.json(
      { error: "Failed to update baseline" },
      { status: 500 },
    );
  }
}
