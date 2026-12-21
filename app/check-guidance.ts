import type { DashboardEndpoint } from "./dashboard-types";

import { demoVersion } from "../lib/contractlens/demo-data";

export function usedPreviousBaseline(endpoint: DashboardEndpoint) {
  const run = endpoint.testRuns[0];
  const source = run?.status === "BASELINE_CREATED" ? run.targetUrl : run?.baselineSourceUrl;
  return source != null && source !== endpoint.baselineSourceUrl;
}

export function checkGuidance(endpoint: DashboardEndpoint, isBaseline: boolean) {
  const run = endpoint.testRuns[0];
  const target = demoVersion(endpoint.url);
  const baseline = demoVersion(endpoint.baselineSourceUrl);
  const previous = run?.targetUrl;
  if (endpoint.baselineSchema === null) {
    return {
      label: "Get started",
      message: "Select Run check to save the first response as your baseline.",
    };
  }

  // The next check uses the current configuration, not the last run's URLs.
  const preview = target && baseline
    ? `Next check: ${baseline} baseline → ${target} target`
    : null;
  if (previous != null && previous !== endpoint.url) {
    return {
      label: preview ?? "Target changed",
      message: preview ? "" : "Run a check for the new target.",
    };
  }

  if (isBaseline || usedPreviousBaseline(endpoint)) {
    return {
      label: preview ?? "Next check",
      message: preview ? "" : "Run a check against the new baseline.",
    };
  }

  if (run?.status === "ERROR") {
    return {
      label: preview ?? "Check incomplete",
      message: "Run check to retry.",
    };
  }

  if (run && previous === null) {
    return {
      label: preview ?? "Next check",
      message: "Previous target unknown.",
    };
  }

  if (preview) {
    const other = baseline === "v1" ? "v2" : "v1";
    if (target === baseline) {
      return {
        label: preview,
        message:
          run?.status === "PASS" && previous === endpoint.url
            ? `Try ${other} to see changes.`
            : "",
      };
    }
    if (
      run?.status === "FAIL" &&
      previous === endpoint.url &&
      run.baselineSourceUrl === endpoint.baselineSourceUrl
    ) {
      return {
        label: preview,
        message: "Expected demo failure.",
      };
    }
    return {
      label: preview,
      message: "",
    };
  }

  return {
    label: "Next check",
    message: "Changing the target keeps your saved baseline. Select Run check to compare responses.",
  };
}
