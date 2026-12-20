import type { SchemaDiff } from "./types";

// Saved JSON is untyped. Reject the whole comparison if even one change
// is malformed: dropping it could hide a breaking change.
export function isSchemaDiffArray(value: unknown): value is SchemaDiff[] {
  return Array.isArray(value) && value.every(isSchemaDiff);
}

function isSchemaDiff(diff: unknown): diff is SchemaDiff {
  if (!diff || typeof diff !== "object") return false;
  if (!("path" in diff) || typeof diff.path !== "string") return false;
  if (
    !("severity" in diff) ||
    (diff.severity !== "breaking" && diff.severity !== "info")
  ) {
    return false;
  }
  if ("from" in diff && typeof diff.from !== "string") return false;
  if ("to" in diff && typeof diff.to !== "string") return false;
  if (!("type" in diff)) return false;
  if (diff.type === "TYPE_CHANGED") return "from" in diff && "to" in diff;
  return diff.type === "MISSING_FIELD" || diff.type === "NEW_FIELD";
}
