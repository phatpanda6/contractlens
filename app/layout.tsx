import type { Metadata } from "next";
import { FailureRecovery } from "./failure-recovery";
import "./globals.css";

export const metadata: Metadata = {
  title: "ContractLens | API Response Drift Detection",
  description:
    "Detect breaking API response changes by comparing live responses against a saved baseline.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className="h-full antialiased"
    >
      <body
        className="min-h-full flex flex-col"
        data-hosted-demo={process.env.HOSTED_DEMO_MODE === "true" || undefined}
      >
        <FailureRecovery>{children}</FailureRecovery>
      </body>
    </html>
  );
}
