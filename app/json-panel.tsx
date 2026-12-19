"use client";

import { useEffect, useState } from "react";
import type { SchemaDiff } from "@/lib/contractlens";
import { UiIcon } from "./ui-icon";

// Render tokens as React text, never HTML from an endpoint response.
function highlightLine(line: string) {
  return line
    .split(
      /("(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g,
    )
    .map((token, index) => {
      let kind = "json-punctuation";
      if (/^".*:\s*$/.test(token)) kind = "json-key";
      else if (token.startsWith('"')) kind = "json-string";
      else if (/^(true|false|null)$/.test(token)) kind = "json-literal";
      else if (/^-?\d/.test(token)) kind = "json-number";
      return (
        <span className={kind} key={index}>
          {token}
        </span>
      );
    });
}

export function JsonPanel({
  title,
  diffs,
  side,
  value,
  sourceUrl,
  sourceLabel,
  emptyMessage,
}: {
  title: string;
  diffs: SchemaDiff[] | null;
  side: "baseline" | "latest";
  value: unknown;
  sourceUrl: string | null;
  sourceLabel: string;
  emptyMessage: string;
}) {
  const json = value === null ? "" : (JSON.stringify(value, null, 2) ?? "");
  const lines = json.split("\n");
  const [copy, setCopy] = useState<{ json: string; status: string } | null>(
    null,
  );
  const feedback = copy?.json === json ? copy.status : "";
  useEffect(() => {
    if (!copy) return;
    const timer = setTimeout(() => setCopy(null), 2000);
    return () => clearTimeout(timer);
  }, [copy]);
  async function copyJson() {
    try {
      await navigator.clipboard.writeText(json);
      setCopy({ json, status: "Copied" });
    } catch {
      setCopy({ json, status: "Select text to copy" });
    }
  }

  // Only mark unambiguous top-level keys. Bare key names inside nested
  // objects and individual list items are not schema paths.
  const marks = new Map<string, string>();
  for (const diff of diffs ?? []) {
    if (!diff.path || diff.path === "$" || /[.\[\]]/.test(diff.path)) continue;
    if (side === "baseline" && diff.type !== "NEW_FIELD") {
      marks.set(JSON.stringify(diff.path), "removed");
    }
    if (side === "latest" && diff.type !== "MISSING_FIELD") {
      marks.set(JSON.stringify(diff.path), "added");
    }
  }
  const isTruncated =
    lines.length > 200 || lines.some((line) => line.length > 2000);

  return (
    <section className="json-panel" aria-label={title}>
      <div className="json-header">
        <h4>{title}</h4>
        {json && (
          <button
            type="button"
            onClick={copyJson}
            title="Copy full JSON"
            aria-label={`Copy ${title} JSON`}
          >
            <span role="status">{feedback}</span>
            <UiIcon name={feedback === "Copied" ? "check" : "copy"} />
          </button>
        )}
      </div>
      <p className="json-source">
        {sourceUrl ? (
          <>
            {sourceLabel} <code>{sourceUrl}</code>
          </>
        ) : (
          "Source not recorded"
        )}
      </p>
      {value === null ? (
        <p className="json-empty">{emptyMessage}</p>
      ) : (
        <pre tabIndex={0} aria-label={`${title} JSON`}>
          <code>
            {lines.slice(0, 200).map((line, index) => {
              const key = /^  ("(?:\\.|[^"\\])*"):/.exec(line)?.[1];
              const mark = key && marks.get(key);
              return (
                <span className="json-line" data-change={mark} key={index}>
                  {highlightLine(line.slice(0, 2000))}
                </span>
              );
            })}
          </code>
        </pre>
      )}
      {isTruncated && (
        <p className="json-preview-note">
          Preview limited to 200 lines and 2,000 characters per line. The
          complete response is preserved in the saved check.
        </p>
      )}
    </section>
  );
}
