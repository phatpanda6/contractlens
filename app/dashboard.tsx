"use client";

import { formatDiff } from "@/lib/contractlens";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EndpointConfigForm } from "./endpoint-config-form";
import { checkGuidance, demoVersion } from "./check-guidance";
import { AcceptBaselineButton } from "./accept-baseline-button";
import { AiExplanation, type ExplanationStatus } from "./ai-explanation";
import {
  EndpointActionsProvider,
  type EndpointAction,
} from "./endpoint-actions";
import {
  addExplanationToRun,
  applySavedResult,
  latestResponseIsBaseline,
  savedComparison,
} from "./saved-result";
import { ResponseView } from "./response-view";
import { Signal } from "./signal";
import { JsonPanel } from "./json-panel";
import { UiIcon } from "./ui-icon";
import type { DashboardProject, DashboardTestRun } from "./dashboard-types";

const statusPresentation = {
  BASELINE_CREATED: {
    label: "Baseline created",
    title: "Your baseline is ready",
    tone: "neutral",
    colorClasses: "bg-blue-100 text-blue-700",
  },
  PASS: {
    label: "Pass",
    title: "No breaking changes",
    tone: "pass",
    colorClasses: "bg-emerald-100 text-emerald-700",
  },
  FAIL: {
    label: "Fail",
    title: "Breaking schema changes",
    tone: "fail",
    colorClasses: "bg-red-100 text-red-700",
  },
  ERROR: {
    label: "Error",
    title: "The check could not complete",
    tone: "error",
    colorClasses: "bg-amber-100 text-amber-700",
  },
} as const;

const melbourneDateTimeFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Australia/Melbourne",
  timeZoneName: "short",
});

function historyDescription(
  run: DashboardTestRun,
  comparison: ReturnType<typeof savedComparison>,
) {
  if (run.status === "ERROR")
    return run.errorMessage ?? "Check could not complete";
  if (run.status === "BASELINE_CREATED")
    return "First response saved as the contract";
  if (!comparison) return "Comparison unavailable";
  if (!comparison.diffs.length) return "No schema changes";
  return `${comparison.breaking} breaking · ${comparison.info} informational`;
}

function changeCount(count: number, label: string) {
  return `${count} ${label} ${count === 1 ? "change" : "changes"}`;
}

function RunSources({
  run,
  compact = false,
}: {
  run: DashboardTestRun;
  compact?: boolean;
}) {
  const { baselineSourceUrl, targetUrl, status } = run;
  if (status === "BASELINE_CREATED" || status === "ERROR") {
    return (
      <span>
        {status === "BASELINE_CREATED" ? "Captured from" : "Attempted"}{" "}
        <code>{targetUrl ?? "Not recorded"}</code>
      </span>
    );
  }

  function source(url: string | null) {
    if (!url) return "Not recorded";
    return compact ? (demoVersion(url) ?? url) : url;
  }

  return (
    <dl className="run-sources" aria-label="Comparison at check time">
      <div>
        <dt>Baseline</dt>
        <dd>
          <code>{source(baselineSourceUrl)}</code>
        </dd>
      </div>
      <div>
        <dt>
          <UiIcon name="arrow" />
          Checked
        </dt>
        <dd>
          <code>{source(targetUrl)}</code>
        </dd>
      </div>
    </dl>
  );
}

function revealIfNeeded(target: HTMLElement, area = target) {
  const bounds = area.getBoundingClientRect();
  const header =
    document.querySelector(".app-header")?.getBoundingClientRect().bottom ?? 0;
  if (bounds.top >= header && bounds.bottom <= window.innerHeight) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({
    block: "start",
    behavior: reduced ? "instant" : "smooth",
  });
}

export function Dashboard({
  project,
  isHostedDemoMode,
  canRequestAiExplanation,
}: {
  project: DashboardProject;
  isHostedDemoMode: boolean;
  canRequestAiExplanation: boolean;
}) {
  const [activeEndpoint, setActiveEndpoint] = useState(
    project.endpoints[0] ?? null,
  );

  const [previousProject, setPreviousProject] = useState(project);
  if (previousProject !== project) {
    setPreviousProject(project);
    setActiveEndpoint(project.endpoints[0] ?? null);
  }

  const [explanationRequest, setExplanationRequest] = useState<{
    runId: string;
    status: Exclude<ExplanationStatus, "idle">;
  } | null>(null);
  const guideRef = useRef<HTMLDetailsElement>(null);
  const [selection, setSelection] = useState<{
    runId: string;
    index: number;
  } | null>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  const evidence = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!selection) return;
    const heading = evidence.current;
    if (!heading) return;
    heading.focus({ preventScroll: true });
    revealIfNeeded(heading, heading.closest("section") ?? heading);
  }, [selection]);

  function handleSavedResult(action: EndpointAction, result: unknown) {
    if (activeEndpoint === null) return;
    if (action !== "save") setSelection(null);
    setActiveEndpoint(applySavedResult(activeEndpoint, action, result));
  }

  if (activeEndpoint === null) {
    return (
      <main className="workspace message-workspace">
        <div className="message-card">
          <span className="result-icon">
            <UiIcon name="info" />
          </span>
          <h1>Demo endpoint unavailable</h1>
          <p>
            ContractLens loaded the Demo Project, but no endpoint was found.
            Please try again later.
          </p>
        </div>
      </main>
    );
  }

  const recentRuns = activeEndpoint.testRuns.map((run) => ({
    run,
    comparison: savedComparison(run),
  }));
  const latestRun = recentRuns[0]?.run ?? null;
  const comparison = recentRuns[0]?.comparison ?? null;
  const explanation = latestRun?.aiExplanation?.trim() || null;
  const explanationStatus =
    explanationRequest && explanationRequest.runId === latestRun?.id
      ? explanationRequest.status
      : "idle";
  const isExplaining = explanationRequest?.status === "generating";

  async function handleExplain() {
    if (
      !canRequestAiExplanation ||
      latestRun?.status !== "FAIL" ||
      explanation ||
      isExplaining
    )
      return;
    const runId = latestRun.id;
    setExplanationRequest({ runId, status: "generating" });
    try {
      const response = await fetch(
        `/api/endpoints/${activeEndpoint.id}/run/${runId}/explain`,
        { method: "POST" },
      );

      if (!response.ok) {
        throw new Error("Explanation failed. Please try again.");
      }

      const result: unknown = await response.json();
      if (
        result === null ||
        typeof result !== "object" ||
        !("aiExplanation" in result) ||
        typeof result.aiExplanation !== "string" ||
        result.aiExplanation.trim().length === 0
      ) {
        throw new Error("Explanation failed. Please try again");
      }

      const generatedText = result.aiExplanation;

      setActiveEndpoint((current) =>
        current === null
          ? current
          : addExplanationToRun(current, runId, generatedText),
      );
      setExplanationRequest({ runId, status: "ready" });
    } catch {
      setExplanationRequest({ runId, status: "error" });
    }
  }

  const latestRunTargetUrl = latestRun?.targetUrl ?? null;

  const hasDifferentTarget =
    latestRunTargetUrl !== null && latestRunTargetUrl !== activeEndpoint.url;

  const persistedPanels = {
    baselineResponse: activeEndpoint.baselineExample ?? null,
    baselineSchema: activeEndpoint.baselineSchema ?? null,
    latestResponse: latestRun?.responseBody ?? null,
    latestSchema: latestRun?.detectedSchema ?? null,
  };

  const latestStatusPresentation =
    latestRun && statusPresentation[latestRun.status];
  const latestDiffs = comparison?.diffs ?? null;
  const latestDiffCount = latestDiffs?.length ?? null;
  const messages = latestDiffs ? formatDiff(latestDiffs) : [];
  const changeSummary = comparison
    ? `${changeCount(comparison.breaking, "breaking")} and ${changeCount(comparison.info, "informational")}.`
    : "";
  const isBaseline =
    comparison !== null && latestResponseIsBaseline(activeEndpoint);
  const isHistorical = hasDifferentTarget || isBaseline;
  const resultTitle = isBaseline
    ? "This check used the previous baseline"
    : hasDifferentTarget
      ? "This check used a different endpoint"
      : (latestStatusPresentation?.title ?? "Ready for your first check");
  const resultTone = isHistorical
    ? "neutral"
    : (latestStatusPresentation?.tone ?? "neutral");

  // The table describes the recorded check. Once accepted, the current
  // baseline and latest panels match and must not show those old changes.
  const panelDiffs = isBaseline ? null : latestDiffs;
  const selected =
    selection && selection.runId === latestRun?.id
      ? (panelDiffs?.[selection.index] ?? null)
      : null;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to comparison
      </a>
      <header className="app-header">
        <div className="header-inner">
          <Link
            href="/"
            prefetch={false}
            className="brand"
            aria-label="ContractLens home"
          >
            <span className="brand-icon">
              <UiIcon name="lens" width="25" height="25" />
            </span>
            ContractLens
          </Link>
          <span className="environment-badge">
            <span />
            {isHostedDemoMode ? "Live demo" : "Workspace"}
          </span>
          <nav aria-label="Main navigation">
            <a
              href="#how-it-works"
              aria-label="How it works"
              onClick={(event) => {
                const guide = guideRef.current;
                if (
                  !guide ||
                  guide.open ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                guide.open = true;
                guide.querySelector("summary")?.focus({ preventScroll: true });
                if (location.hash !== "#how-it-works") {
                  history.pushState(null, "", "#how-it-works");
                }
              }}
            >
              <UiIcon name="book" />
              <span>How it works</span>
            </a>
            <a href="#history-heading" aria-label="History">
              <UiIcon name="clock" />
              <span>History</span>
            </a>
            <a
              href="https://github.com/phatpanda6/contractlens"
              target="_blank"
              rel="noreferrer"
              className="source-link"
              aria-label="Source code (opens in a new tab)"
            >
              <UiIcon name="github" />
              <span>Source code</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </nav>
        </div>
      </header>

      <main id="main-content" className="workspace" tabIndex={-1}>
        <EndpointActionsProvider onSavedResult={handleSavedResult}>
          <div className="intro">
            <div>
              <h1>
                Catch breaking API changes<span>.</span>
              </h1>
              <p>Compare a live JSON response with your saved baseline.</p>
            </div>
            <Signal />
          </div>

          <EndpointConfigForm
            endpointId={activeEndpoint.id}
            initialName={activeEndpoint.name}
            initialUrl={activeEndpoint.url}
            baselineUrl={activeEndpoint.baselineSourceUrl}
            method={activeEndpoint.method}
            isHostedDemoMode={isHostedDemoMode}
            guidance={checkGuidance(activeEndpoint, isBaseline)}
            hasDifferentTarget={hasDifferentTarget}
          />

          {isHostedDemoMode && (
            <p className="shared-notice">
              <UiIcon name="info" />
              Shared demo · Changes to the endpoint, baseline, and history are
              visible to other visitors.
            </p>
          )}

          <div className="results-layout">
            <section
              className={`comparison-card result-${resultTone}`}
              aria-labelledby="comparison-heading"
            >
              <p className="sr-only" role="status" aria-atomic="true">
                {latestRun === null
                  ? "No recorded check yet."
                  : `Latest recorded check: ${resultTitle}. ${changeSummary} Target: ${latestRunTargetUrl ?? "not recorded"}.`}
              </p>
              <div className="result-header" key={`summary-${latestRun?.id}`}>
                <div className="result-main">
                  <span className="result-icon">
                    <UiIcon
                      name={
                        resultTone === "fail"
                          ? "alert"
                          : resultTone === "pass"
                            ? "check"
                            : "info"
                      }
                      width="22"
                      height="22"
                    />
                  </span>
                  <div>
                    <p className="eyebrow">
                      {isHistorical ? "Previous result" : "Latest check"}
                    </p>
                    <h2 id="comparison-heading">{resultTitle}</h2>
                    {comparison ? (
                      <p className="result-counts">
                        <span
                          className={
                            comparison.breaking ? "count-breaking" : undefined
                          }
                        >
                          <strong>{comparison.breaking}</strong> breaking
                        </span>
                        <span className="count-divider" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={comparison.info ? "count-info" : undefined}
                        >
                          <strong>{comparison.info}</strong> informational
                        </span>
                      </p>
                    ) : (
                      <p className="result-description">
                        {latestRun?.status === "BASELINE_CREATED"
                          ? "Future checks will compare against this saved response."
                          : latestRun?.status === "ERROR"
                            ? "Resolve the error below, then run another check."
                            : activeEndpoint.baselineSchema === null
                              ? "Run a check to save your first baseline."
                              : "Run a check to compare a live response with your saved baseline."}
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className={`status-badge ${latestStatusPresentation?.colorClasses ?? "bg-stone-100 text-stone-700"}`}
                >
                  {latestStatusPresentation?.label ?? "Not run yet"}
                </span>
              </div>
              {latestRun !== null && (
                <div className="result-metadata">
                  <RunSources run={latestRun} />
                  <time dateTime={latestRun.createdAt.toISOString()}>
                    <UiIcon name="clock" />
                    {melbourneDateTimeFormatter.format(latestRun.createdAt)}
                  </time>
                </div>
              )}

              {latestRun !== null && (
                <section
                  className="changes-section"
                  aria-labelledby="changes-heading"
                >
                  <div className="changes-heading">
                    <h3 id="changes-heading">Detected changes</h3>
                    <span>
                      {latestDiffCount === null
                        ? "Awaiting comparison"
                        : `${latestDiffCount} ${latestDiffCount === 1 ? "change" : "changes"} found`}
                    </span>
                    <a className="evidence-link" href="#response-heading">
                      View evidence <UiIcon name="arrow" />
                    </a>
                  </div>
                  {latestDiffs === null ? (
                    <div className="comparison-empty">
                      <UiIcon name="info" />
                      <p>
                        {latestRun?.status === "ERROR"
                          ? (latestRun.errorMessage ??
                            "The latest check failed before a response could be saved.")
                          : latestRun.status === "BASELINE_CREATED"
                            ? "Baseline captured. The next check will show any differences."
                            : "The saved comparison could not be read. Run a new check."}
                      </p>
                    </div>
                  ) : latestDiffs.length === 0 ? (
                    <div className="comparison-empty">
                      <UiIcon name="check" />
                      <p>No schema changes detected.</p>
                    </div>
                  ) : (
                    <>
                      <table className="diff-table">
                        <caption className="sr-only">
                          Field changes in the latest recorded check
                        </caption>
                        <thead>
                          <tr>
                            <th scope="col">Field</th>
                            <th scope="col">Baseline at check</th>
                            <th scope="col">Latest at check</th>
                            <th scope="col">Schema impact</th>
                          </tr>
                        </thead>
                        <tbody>
                          {latestDiffs.map((diff, index) => (
                            <tr
                              key={index}
                              data-selected={selected === diff || undefined}
                            >
                              <th scope="row">
                                <div className="field-change">
                                  <span className={`change-icon ${diff.type}`}>
                                    <UiIcon
                                      name={
                                        diff.type === "MISSING_FIELD"
                                          ? "minus"
                                          : diff.type === "NEW_FIELD"
                                            ? "plus"
                                            : "change"
                                      }
                                    />
                                  </span>
                                  {panelDiffs ? (
                                    <button
                                      className="inspect-field"
                                      type="button"
                                      aria-label={`Inspect ${diff.path || "$"}`}
                                      aria-pressed={selected === diff}
                                      aria-controls="comparison-evidence"
                                      onClick={(event) => {
                                        origin.current = event.currentTarget;
                                        setSelection({
                                          runId: latestRun.id,
                                          index,
                                        });
                                      }}
                                    >
                                      <code>{diff.path || "$"}</code>
                                      <UiIcon name="arrow" />
                                    </button>
                                  ) : (
                                    <code>{diff.path || "$"}</code>
                                  )}
                                </div>
                                <span className="sr-only">
                                  {messages[index]}
                                </span>
                              </th>
                              <td data-label="Baseline">
                                <code
                                  className={
                                    diff.type === "NEW_FIELD"
                                      ? "value-absent"
                                      : ""
                                  }
                                >
                                  {diff.type === "NEW_FIELD"
                                    ? "Absent"
                                    : (diff.from ?? "Present")}
                                </code>
                              </td>
                              <td data-label="Latest">
                                <UiIcon name="arrow" className="delta-arrow" />
                                <code
                                  className={`value-chip ${diff.severity === "breaking" ? "value-breaking" : "value-info"}`}
                                >
                                  {diff.type === "MISSING_FIELD"
                                    ? "Missing"
                                    : (diff.to ?? "Added")}
                                </code>
                              </td>
                              <td data-label="Impact">
                                <span
                                  className={`severity-badge ${diff.severity === "breaking" ? "severity-breaking" : "severity-info"}`}
                                >
                                  <span />
                                  {diff.severity === "breaking"
                                    ? "Breaking"
                                    : "Informational"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {/* "Breaking" is a rule about the response shape, not proof
                        that a particular frontend fails. Say so next to the label. */}
                      {comparison && comparison.breaking > 0 && (
                        <p className="evidence-note">
                          <UiIcon name="info" />
                          These changes can break code that uses the affected
                          fields. No frontend tests ran here.
                        </p>
                      )}
                    </>
                  )}
                </section>
              )}

              {latestRun?.status === "FAIL" &&
                (canRequestAiExplanation || explanation) && (
                  <AiExplanation
                    text={explanation}
                    status={explanationStatus}
                    requestPending={isExplaining}
                    onExplain={handleExplain}
                  />
                )}

              <ResponseView
                headingRef={evidence}
                selected={selected}
                clearSelection={() => {
                  setSelection(null);
                  if (origin.current) {
                    origin.current.focus({ preventScroll: true });
                    revealIfNeeded(origin.current);
                  }
                }}
                responses={
                  <>
                    <JsonPanel
                      selected={selected}
                      diffs={panelDiffs}
                      side="baseline"
                      title="Saved baseline response"
                      sourceUrl={activeEndpoint.baselineSourceUrl}
                      sourceLabel="Captured from"
                      value={persistedPanels.baselineResponse}
                      emptyMessage="No baseline response captured yet. Run a check to capture one."
                    />
                    <JsonPanel
                      selected={selected}
                      diffs={panelDiffs}
                      side="latest"
                      title="Latest checked response"
                      sourceUrl={latestRunTargetUrl}
                      sourceLabel="Checked"
                      value={persistedPanels.latestResponse}
                      emptyMessage={
                        latestRun?.status === "ERROR"
                          ? (latestRun.errorMessage ??
                            "The latest check failed before a response could be saved.")
                          : "Run a check to see the latest response."
                      }
                    />
                  </>
                }
                schemas={
                  <>
                    <JsonPanel
                      schema
                      selected={selected}
                      diffs={panelDiffs}
                      side="baseline"
                      title="Saved baseline schema"
                      sourceUrl={activeEndpoint.baselineSourceUrl}
                      sourceLabel="Captured from"
                      value={persistedPanels.baselineSchema}
                      emptyMessage="No baseline schema captured yet."
                    />
                    <JsonPanel
                      schema
                      selected={selected}
                      diffs={panelDiffs}
                      side="latest"
                      title="Latest checked schema"
                      sourceUrl={latestRunTargetUrl}
                      sourceLabel="Checked"
                      value={persistedPanels.latestSchema}
                      emptyMessage={
                        latestRun?.status === "ERROR"
                          ? (latestRun.errorMessage ??
                            "The latest check failed before a schema could be detected.")
                          : "No latest schema available yet."
                      }
                    />
                  </>
                }
              />

              {latestRun !== null &&
                latestDiffs !== null &&
                latestDiffs.length > 0 && (
                  <AcceptBaselineButton
                    key={latestRun.id}
                    endpointId={activeEndpoint.id}
                    testRunId={latestRun.id}
                    hasDifferentTarget={hasDifferentTarget}
                    isBaseline={isBaseline}
                  />
                )}
            </section>
            <aside className="side-rail" aria-label="Check history and tools">
              <section
                className="history-card"
                aria-labelledby="history-heading"
              >
                <div className="section-toolbar">
                  <h2 id="history-heading">
                    <UiIcon name="clock" />
                    Recent checks
                  </h2>
                  <span className="section-caption">
                    {recentRuns.length} saved
                  </span>
                </div>
                {recentRuns.length === 0 ? (
                  <p className="history-empty">
                    Your last five checks will appear here.
                  </p>
                ) : (
                  <ol className="history-list">
                    {recentRuns.map(({ run, comparison }) => {
                      const presentation = statusPresentation[run.status];
                      return (
                        <li key={run.id}>
                          <span
                            className={`status-badge ${presentation.colorClasses}`}
                          >
                            {presentation.label}
                          </span>
                          <div className="history-target">
                            <RunSources run={run} compact />
                          </div>
                          <span className="history-description">
                            {historyDescription(run, comparison)}
                          </span>
                          <time dateTime={run.createdAt.toISOString()}>
                            {melbourneDateTimeFormatter.format(run.createdAt)}
                          </time>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              <section className="skill-card" aria-labelledby="skill-heading">
                <h2 id="skill-heading">
                  <UiIcon name="terminal" /> Claude Code skill
                </h2>
                <p>
                  See which code uses a changed field and test whether it
                  actually breaks.
                </p>
                <a
                  href="https://github.com/phatpanda6/contractlens#investigate-an-api-change-in-claude-code"
                  target="_blank"
                  rel="noreferrer"
                >
                  Explore the skill <UiIcon name="external" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </section>
            </aside>
          </div>
        </EndpointActionsProvider>

        <details
          ref={guideRef}
          id="how-it-works"
          className="how-it-works"
          onToggle={async (event) => {
            const guide = event.currentTarget;
            if (!guide.open) return;
            // Wait for the expanded height before choosing the scroll destination.
            const transitions = guide.getAnimations({ subtree: true });
            await Promise.allSettled(transitions.map((a) => a.finished));
            if (guide.open) revealIfNeeded(guide);
          }}
        >
          <summary>
            New to ContractLens? <span>Here’s the two-minute workflow</span>
            <UiIcon name="arrow" />
          </summary>
          <div className="how-it-works-body">
            <div>
              <b>01 / Check the baseline</b>
              {isHostedDemoMode ? (
                <p>
                  Look at the saved baseline below the table. Choose the same
                  version (v1 or v2) and select Run check to see a match.
                </p>
              ) : (
                <p>
                  Run a check against the saved baseline. If there is no
                  baseline yet, the first successful check creates one.
                </p>
              )}
            </div>
            <div>
              <b>02 / See what changed</b>
              {isHostedDemoMode ? (
                <p>
                  Choose the other version and run again. A Fail is expected:
                  the response shape changed. Review the fields below the
                  result.
                </p>
              ) : (
                <p>
                  Run the saved endpoint again after its response changes, or
                  choose Version 2 when practising with the included example.
                  Inspect the detected field and type changes alongside the
                  response.
                </p>
              )}
            </div>
            <div>
              <b>03 / Accept intentionally</b>
              <p>
                If the change is expected, accept the recorded response as your
                new baseline. Run again to verify. Previous results stay in
                history.
              </p>
            </div>
          </div>
        </details>
        <footer className="workspace-footer">
          <span>
            <span className="footer-dot" />
            Deterministic checks. Explainable results.
          </span>
          <p>
            PASS means no breaking changes were detected in the shape of the
            response. Lists are checked using all of their items.
          </p>
        </footer>
      </main>
    </div>
  );
}
