"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { FailureScreen, type FailureDetails } from "./failure-screen";

// idle: nothing has been retried. retrying: waiting for the page.
// failed: the page broke again. leaving: the dashboard is back.
type Phase = "idle" | "retrying" | "failed" | "leaving";

type Recovery = {
  phase: Phase;
  isPending: boolean;
  setPhase: (phase: Phase) => void;
  retry: (details: FailureDetails, reload: () => void) => void;
};

const RecoveryContext = createContext<Recovery | null>(null);

function useRecovery() {
  const recovery = useContext(RecoveryContext);
  if (!recovery) throw new Error("FailureRecovery is missing");
  return recovery;
}

// This sits above the page, so it remembers a retry while Next.js swaps the
// error page for something else. A copy of the popup stays on top until the
// dashboard is ready underneath, then fades out.
export function FailureRecovery({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [details, setDetails] = useState<FailureDetails | null>(null);
  const [isPending, startTransition] = useTransition();

  function retry(nextDetails: FailureDetails, reload: () => void) {
    setDetails(nextDetails);
    setPhase("retrying");
    startTransition(reload);
  }

  return (
    <RecoveryContext value={{ phase, isPending, setPhase, retry }}>
      {children}
      {details && (phase === "retrying" || phase === "leaving") && (
        <FailureScreen
          {...details}
          isRetrying
          cover={phase}
          onCoverGone={() => setPhase("idle")}
        />
      )}
    </RecoveryContext>
  );
}

// The interactive error page. `reload` asks Next.js for the page again.
export function FailurePage({
  reload,
  ...details
}: FailureDetails & { reload: () => void }) {
  const { phase, isPending, setPhase, retry } = useRecovery();

  // The retry has finished and this page is still here, so it did not work.
  useEffect(() => {
    if (phase === "retrying" && !isPending) setPhase("failed");
  }, [phase, isPending, setPhase]);

  return (
    <FailureScreen
      {...details}
      isRetrying={phase === "retrying"}
      retryFailed={phase === "failed"}
      onRetry={() => retry(details, reload)}
    />
  );
}

// The dashboard calls this. If it arrived after a retry, let the popup go.
export function useFinishRecovery(isReady: boolean) {
  const { phase, setPhase } = useRecovery();

  useEffect(() => {
    if (!isReady || phase !== "retrying") return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    setPhase(reduced ? "idle" : "leaving");
    // The button that had keyboard focus is gone, so continue from the page.
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [isReady, phase, setPhase]);
}
