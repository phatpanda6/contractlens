import type { DashboardEndpoint } from "./dashboard-types";

export function demoVersion(url: string | null) {
  if (url === "/api/demo/products/v1") return "v1";
  if (url === "/api/demo/products/v2") return "v2";
  return null;
}

export function checkGuidance(endpoint: DashboardEndpoint, isBaseline: boolean) {
  const run = endpoint.testRuns[0];
  const target = demoVersion(endpoint.url);
  const baseline = demoVersion(endpoint.baselineSourceUrl);
  const previous = run?.targetUrl;
  if (previous != null && previous !== endpoint.url) {
    const nextAction = target && baseline && target !== baseline
      ? `to compare ${target} with the ${baseline} baseline`
      : `for ${target ?? endpoint.url}`;
    return {
      label: "Target changed",
      message: `The result below is for ${demoVersion(previous) ?? previous}. Select Run check ${nextAction}.`,
    };
  }

  if (isBaseline) {
    return {
      label: "Baseline updated",
      message: "Run another check to verify it. The previous result stays in history.",
    };
  }

  if (run?.status === "ERROR") {
    return {
      label: "Check incomplete",
      message: "Review the error below, then select Run check to retry.",
    };
  }

  if (endpoint.baselineSchema === null) {
    return {
      label: "Get started",
      message: "Select Run check to save the first response as your baseline.",
    };
  }

  if (run && previous === null) {
    return {
      label: "Previous target unknown",
      message: "Select Run check to get a result for the selected endpoint.",
    };
  }

  if (target && baseline) {
    const other = baseline === "v1" ? "v2" : "v1";
    if (target === baseline) {
      return {
        label: `Try the demo · Baseline: ${baseline}`,
        message:
          run?.status === "PASS" && previous === endpoint.url
            ? `Choose ${other} and select Run check to see what changed.`
            : `Select Run check for ${baseline}, then choose ${other} and run again to see what changed.`,
      };
    }
    if (
      run?.status === "FAIL" &&
      previous === endpoint.url &&
      run.baselineSourceUrl === endpoint.baselineSourceUrl
    ) {
      return {
        label: "Demo result",
        message: `This failure is expected. Compare ${target} with the ${baseline} baseline below, or run ${baseline} for a match.`,
      };
    }
    return {
      label: "Try the demo",
      message: `Select Run check to compare ${target} with the ${baseline} baseline.`,
    };
  }

  return {
    label: "Next check",
    message: "Changing the target keeps your saved baseline. Select Run check to compare responses.",
  };
}
