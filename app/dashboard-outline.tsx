import type { ReactNode } from "react";
import styles from "./failure-screen.module.css";
import { UiIcon } from "./ui-icon";

function Bar({ children }: { children: ReactNode }) {
  return <span className={styles.bar}>{children}</span>;
}

// A faint copy of the dashboard behind the error popup. It uses the dashboard's
// own classes and similar text (hidden by the bars), so both line up at every
// screen size without any copied measurements.
export function DashboardOutline() {
  return (
    <div className={`workspace ${styles.outline}`} aria-hidden="true" inert>
      <div className="intro">
        <div>
          <h1>
            <Bar>Catch breaking API changes.</Bar>
          </h1>
          <p>
            <Bar>Compare a live JSON response with your saved baseline.</Bar>
          </p>
        </div>
      </div>

      <div className="endpoint-card">
        <div className="endpoint-toolbar">
          <div className="endpoint-identity">
            <div className="endpoint-name">
              <span className={`method-badge ${styles.bar}`}>GET</span>
              <h2>
                <Bar>Demo Products API</Bar>
              </h2>
            </div>
            <code className="endpoint-address">
              <Bar>/api/demo/products/v1</Bar>
            </code>
          </div>
          <div className="endpoint-shortcuts">
            <button type="button">
              <Bar>Version 1</Bar>
              <span className={`baseline-tag ${styles.bar}`}>Baseline</span>
            </button>
            <button type="button">
              <Bar>Version 2</Bar>
            </button>
          </div>
          <div className="endpoint-buttons">
            <span className={`button ${styles.bar}`}>
              <UiIcon name="edit" />
              Edit endpoint
            </span>
            <span className="run-control">
              <span className={`button ${styles.bar}`}>
                <UiIcon name="play" />
                Run check
              </span>
            </span>
          </div>
        </div>
        <p className="endpoint-choice-guidance">
          <Bar>
            Select Run check for v1, then choose v2 and run again to see what
            changed.
          </Bar>
        </p>
      </div>

      <p className={`shared-notice ${styles.hostedOnly}`}>
        <UiIcon name="info" />
        <Bar>
          Shared demo · Changes to the endpoint, baseline, and history are
          visible to other visitors.
        </Bar>
      </p>

      <div className="results-layout">
        <div className="comparison-card">
          <div className="result-header">
            <div className="result-main">
              <span className={`result-icon ${styles.bar}`} />
              <div>
                <p className="eyebrow">
                  <Bar>Latest check</Bar>
                </p>
                <h2>
                  <Bar>Breaking changes found</Bar>
                </h2>
                <p className="result-counts">
                  <Bar>2 breaking · 1 informational</Bar>
                </p>
              </div>
            </div>
          </div>
          <div className="result-metadata">
            <Bar>Baseline /api/demo/products/v1</Bar>
          </div>
          <div className="changes-section">
            <div className="changes-heading">
              <h3>
                <Bar>Detected changes</Bar>
              </h3>
            </div>
            <div className={styles.rows} />
          </div>
        </div>
        <div className="side-rail">
          <div className="history-card">
            <div className="section-toolbar">
              <h2>
                <Bar>Recent checks</Bar>
              </h2>
            </div>
            <div className={styles.rows} />
          </div>
        </div>
      </div>
    </div>
  );
}
