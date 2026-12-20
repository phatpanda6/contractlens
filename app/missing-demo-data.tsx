"use client";

import { useRouter } from "next/navigation";
import { FailurePage } from "./failure-recovery";

export function MissingDemoData({
  missing,
}: {
  missing: "project" | "endpoint";
}) {
  const router = useRouter();
  return <FailurePage failure={missing} reload={() => router.refresh()} />;
}
