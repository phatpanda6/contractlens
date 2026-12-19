"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { jsonEvidence } from "./json-evidence";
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
  selected,
  schema = false,
  diffs,
  side,
  value,
  sourceUrl,
  sourceLabel,
  emptyMessage,
}: {
  title: string;
  selected: SchemaDiff | null;
  schema?: boolean;
  diffs: SchemaDiff[] | null;
  side: "baseline" | "latest";
  value: unknown;
  sourceUrl: string | null;
  sourceLabel: string;
  emptyMessage: string;
}) {
  const { json, lines, paths } = useMemo(
    () => jsonEvidence(value, schema),
    [value, schema],
  );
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

  const absentType = side === "baseline" ? "NEW_FIELD" : "MISSING_FIELD";
  const marks = new Set<number>();
  for (const diff of selected ? [selected] : (diffs ?? [])) {
    if (diff.type === absentType) continue;
    for (const index of paths.get(diff.path) ?? []) marks.add(index);
  }

  const first = selected ? marks.values().next().value : undefined;
  const start =
    first === undefined
      ? 0
      : Math.max(0, Math.min(first - 10, lines.length - 200));
  const preview = lines.slice(start, start + 200);
  const clipped = preview.some((line) => line.length > 2000);
  const codeBox = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const box = codeBox.current;
    if (!box) return;
    const match = box.querySelector<HTMLElement>("[data-change]");
    box.scrollTop =
      selected && match ? match.offsetTop - box.clientHeight / 3 : 0;
    box.scrollLeft = 0;
  }, [selected, schema, value]);

  return (
    <section className="json-panel" aria-label={title}>
      <div className="json-header">
        <h4>{title}</h4>
        {value !== null && (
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
      {selected && (
        <p className="match-note">
          {selected.type === absentType
            ? side === "baseline"
              ? "Not present in the baseline"
              : "Not present in the latest check"
            : first === undefined || value === null
              ? "No unambiguous match in this view"
              : `Line ${first + 1}${marks.size > 1 ? ` · ${marks.size} occurrences` : ""}`}
        </p>
      )}
      {value === null ? (
        <p className="json-empty">{emptyMessage}</p>
      ) : (
        <pre
          ref={codeBox}
          tabIndex={0}
          aria-label={`${title} JSON`}
          style={{ counterReset: `line ${start}` }}
        >
          <code>
            {preview.map((line, index) => {
              const mark = marks.has(start + index)
                ? side === "baseline"
                  ? "removed"
                  : "added"
                : undefined;
              return (
                <span className="json-line" data-change={mark} key={index}>
                  {highlightLine(line.slice(0, 2000))}
                </span>
              );
            })}
          </code>
        </pre>
      )}
      {(lines.length > 200 || clipped) && (
        <p className="json-preview-note">
          Showing lines {start + 1}–{start + preview.length} of {lines.length}.
          {clipped && " Long lines cut at 2,000 characters."} Copy for full
          JSON.
        </p>
      )}
    </section>
  );
}
