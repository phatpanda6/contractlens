"use client";

import { useState } from "react";
import { useEndpointActions } from "./endpoint-actions";
import { UiIcon } from "./ui-icon";

export function AcceptBaselineButton({
  endpointId,
  testRunId,
  hasDifferentTarget,
  isBaseline,
}: {
  endpointId: string;
  testRunId: string;
  hasDifferentTarget: boolean;
  isBaseline: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const { pendingAction, hasUnsavedChanges, performAction } =
    useEndpointActions();
  const isAccepting = pendingAction === "accept";

  function handleAccept() {
    setError(null);
    performAction("accept", async () => {
      try {
        const response = await fetch(`/api/endpoints/${endpointId}/baseline`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ testRunId }),
        });
        if (!response.ok) throw new Error("The baseline could not be updated");
        return await response.json();
      } catch (caughtError) {
        setError(
          caughtError instanceof Error
            ? caughtError.message
            : "The baseline could not be updated",
        );
        return null;
      }
    });
  }

  if (isBaseline) {
    return (
      <div className="accept-bar">
        <div>
          <p className="accept-title">Baseline accepted</p>
          <p>
            Both panels show the same response because it is now the baseline.
            Run a new check to see the latest comparison.
          </p>
        </div>
        <a className="button button-secondary" href="#run-controls">
          Back to check controls
        </a>
      </div>
    );
  }

  return (
    <div className="accept-bar">
      <div>
        <p className="accept-title">Is this change intentional?</p>
        <p id="accept-explanation">
          Use this recorded response as the baseline for future checks. Previous
          results stay unchanged.
        </p>
        {(hasDifferentTarget || hasUnsavedChanges) && (
          <p className="accept-hint">
            Save your target and run a new check before accepting a response.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={handleAccept}
        disabled={
          pendingAction !== null || hasDifferentTarget || hasUnsavedChanges
        }
        aria-busy={isAccepting}
        aria-describedby="accept-explanation"
        className="button button-secondary"
      >
        <UiIcon name="arrow" />
        {isAccepting ? "Updating baseline…" : "Accept as new baseline"}
      </button>
      {error !== null && (
        <p role="alert" className="accept-feedback error-text">
          {error}
        </p>
      )}
    </div>
  );
}
