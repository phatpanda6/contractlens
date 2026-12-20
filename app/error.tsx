"use client";

import { FailurePage } from "./failure-recovery";

type DashboardErrorProps = {
  error: Error & { digest?: string };
  unstable_retry: () => void;
};

export default function DashboardError({
  error,
  unstable_retry,
}: DashboardErrorProps) {
  return (
    <FailurePage
      failure="page"
      reference={error.digest}
      reload={unstable_retry}
    />
  );
}
