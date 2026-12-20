"use client";

import { useState, type ReactNode, type RefObject } from "react";
import type { SchemaDiff } from "@/lib/contractlens";
import { UiIcon } from "./ui-icon";

export function ResponseView({
  headingRef,
  selected,
  clearSelection,
  responses,
  schemas,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  selected: SchemaDiff | null;
  clearSelection: () => void;
  responses: ReactNode;
  schemas: ReactNode;
}) {
  const [view, setView] = useState("response");

  return (
    <section
      id="comparison-evidence"
      className="response-section"
      aria-labelledby="response-heading"
      onKeyDown={(event) => {
        if (selected && event.key === "Escape") clearSelection();
      }}
    >
      <div className="section-toolbar">
        <h3 id="response-heading" ref={headingRef} tabIndex={-1}>
          <UiIcon name="code" /> Comparison evidence
        </h3>
        <fieldset className="view-switch">
          <legend className="sr-only">Evidence view</legend>
          {["response", "schema"].map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="evidence-view"
                value={option}
                checked={view === option}
                onChange={() => setView(option)}
                className="sr-only"
              />
              <span>{option === "response" ? "Response" : "Schema"}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="inspection-panel" inert={!selected}>
        <div>
          <div className="inspection">
            <div role="status">
              {selected && (
                <>
                  <code>{selected.path || "$"}</code>
                  <span>
                    {selected.type === "NEW_FIELD"
                      ? "Added field"
                      : selected.type === "MISSING_FIELD"
                        ? "Removed field"
                        : `${selected.from} → ${selected.to}`}
                  </span>
                  {selected.path.includes("[]") && view === "response" && (
                    <small>
                      Matches show where this field occurs, not which list items
                      changed.
                    </small>
                  )}
                </>
              )}
            </div>
            <button type="button" onClick={clearSelection}>
              <UiIcon name="close" /> Clear focus
            </button>
          </div>
        </div>
      </div>
      <div className="response-grid">
        {view === "response" ? responses : schemas}
      </div>
      <p className="evidence-note">
        The saved baseline is used for future checks. The latest panel shows the
        last recorded check, even if you select a different endpoint.
      </p>
    </section>
  );
}
