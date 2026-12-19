import { isAnyOfShape } from "../lib/contractlens/shape-parts";
import type { JsonSchemaShape } from "../lib/contractlens/types";

// The same order as JSON.stringify(value, null, 2): one line per value,
// plus a closing line for each non-empty container. Strings are escaped.
export function jsonEvidence(value: unknown, schema: boolean) {
  const json = JSON.stringify(value, null, 2) ?? "";
  const lines = json.split("\n");
  const paths = new Map<string, number[]>();
  const ambiguous = new Set<string>();
  let line = 0;

  function visit(
    node: unknown,
    path: string,
    valid = true,
    wrapper?: "union" | "alternative",
  ) {
    const current = path || "$";
    if (!wrapper) {
      if (!valid) ambiguous.add(current);
      else {
        const matches = paths.get(current);
        if (matches) matches.push(line);
        else paths.set(current, [line]);
      }
    }
    line++;
    if (!node || typeof node !== "object") return;

    if (Array.isArray(node)) {
      for (const item of node) {
        if (wrapper === "union") visit(item, path, valid, "alternative");
        else visit(item, current + "[]", valid);
      }
      if (node.length) line++;
      return;
    }

    // $anyOf and its alternatives occupy lines, but introduce no path
    // segments. A real API response never receives this treatment.
    const union = schema && isAnyOfShape(node as JsonSchemaShape);
    const entries = Object.entries(node);
    for (const [key, child] of entries) {
      if (union) visit(child, path, valid, "union");
      else {
        const childPath = path ? path + "." + key : key;
        const safe =
          key !== "" &&
          key !== "$" &&
          !key.includes(".") &&
          !key.includes("[]");
        visit(child, childPath, valid && safe);
      }
    }
    if (entries.length) line++;
  }

  visit(value, "");
  for (const key of ambiguous) paths.delete(key);
  return { json, lines, paths };
}
