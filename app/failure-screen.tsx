import { useEffect, useRef } from "react";
import { DashboardOutline } from "./dashboard-outline";
import styles from "./failure-screen.module.css";
import { UiIcon } from "./ui-icon";

const sourceUrl = "https://github.com/phatpanda6/contractlens";
const demoVideoUrl =
  "https://www.loom.com/share/789d89b95aa64d328a32f2c0d16136d5";

// Each failure is drawn the way ContractLens shows an API change. The JSON is
// an illustration, not a real response.
const failures = {
  page: {
    label: "Page not loaded",
    title: "This one broke on our side",
    message: "The page opened, but the saved endpoint and checks didn’t load.",
    expected: '"workspace": "ready"',
    received: '"workspace": null',
  },
  project: {
    label: "Demo data missing",
    title: "The demo data isn’t here",
    message: "ContractLens loaded, but its demo project couldn’t be found.",
    expected: '"project": "Demo Project"',
    received: '"project": null',
  },
  endpoint: {
    label: "Demo data missing",
    title: "The demo endpoint isn’t here",
    message: "ContractLens loaded, but its demo endpoint couldn’t be found.",
    expected: '"endpoint": "Demo API"',
    received: '"endpoint": null',
  },
};

export type FailureDetails = {
  failure: keyof typeof failures;
  reference?: string;
};

type FailureScreenProps = FailureDetails & {
  isRetrying?: boolean;
  retryFailed?: boolean;
  onRetry?: () => void;
  // Set on the copy that stays on top of the page during a retry.
  cover?: "retrying" | "leaving";
  onCoverGone?: () => void;
};

export function FailureScreen({
  failure,
  reference,
  isRetrying = false,
  retryFailed = false,
  onRetry,
  cover,
  onCoverGone,
}: FailureScreenProps) {
  const { label, title, message, expected, received } = failures[failure];
  const retryButton = useRef<HTMLButtonElement>(null);

  // The button is disabled during a retry, which drops keyboard focus.
  useEffect(() => {
    if (retryFailed) retryButton.current?.focus();
  }, [retryFailed]);

  return (
    <div
      className={`app-shell ${styles.page}`}
      data-cover={cover}
      aria-hidden={cover ? true : undefined}
      inert={cover !== undefined}
      onAnimationEnd={(event) => {
        // Ignore animations that finish inside the popup.
        if (event.target === event.currentTarget) onCoverGone?.();
      }}
    >
      <header className="app-header">
        <div className="header-inner">
          <span className="brand">
            <span className="brand-icon">
              <UiIcon name="lens" width="25" height="25" />
            </span>
            ContractLens
          </span>
          <span className={`environment-badge ${styles.offline}`}>
            <span />
            Offline
          </span>
          <nav aria-label="Main navigation">
            <a
              href={sourceUrl}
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

      <main className={styles.main}>
        <DashboardOutline />

        <div className={styles.popup}>
          <div>
            <div role="alert">
              <p className={styles.label}>
                <UiIcon name="alert" />
                {label}
              </p>
              <h1>{title}</h1>
              <p className={styles.message}>
                {message} Try again, or watch the demo to see how it works.
              </p>
            </div>
            <div className={styles.actions}>
              <button
                ref={retryButton}
                type="button"
                className="button button-primary"
                onClick={onRetry}
                disabled={isRetrying}
                aria-busy={isRetrying}
              >
                {isRetrying ? (
                  <span className="spinner" />
                ) : (
                  <UiIcon name="retry" />
                )}
                {isRetrying ? "Trying again…" : "Try again"}
              </button>
              <a
                href={demoVideoUrl}
                target="_blank"
                rel="noreferrer"
                className="button button-secondary"
              >
                <UiIcon name="play" />
                Watch the demo
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
            <div role="status">
              {retryFailed && !isRetrying && (
                <p className={styles.retryFailed}>
                  <UiIcon name="clock" />
                  Still not loading. Try again in a few minutes.
                </p>
              )}
            </div>
            <div className={styles.footer}>
              {reference && (
                <span>
                  Reference <code>{reference}</code>
                </span>
              )}
              <a href={sourceUrl} target="_blank" rel="noreferrer">
                View on GitHub
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </div>

          <div className={styles.diff} aria-hidden="true">
            <div>
              <span>Expected and received</span>
              <span>1 change</span>
            </div>
            <pre>
              <code>{"{"}</code>
              <code>{'  "app": "ContractLens",'}</code>
              <code data-change="removed">{`  ${expected}`}</code>
              <code data-change="added">{`  ${received}`}</code>
              <code>{"}"}</code>
            </pre>
          </div>
        </div>
      </main>
    </div>
  );
}
