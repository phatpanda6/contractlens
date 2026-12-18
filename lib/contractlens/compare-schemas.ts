import { shapeKinds, splitShape } from "./shape-parts";
import type { JsonSchemaShape, ObjectShape, SchemaDiff } from "./types";

// Compares a baseline shape with a later one and lists every difference.
//
// One rule decides severity: a change is breaking if the new response can
// contain a kind of value the old one never could. If it can only contain
// fewer kinds, it is informational.
export function compareSchemas(
  expected: JsonSchemaShape,
  actual: JsonSchemaShape,
  currentPath: string = "",
): SchemaDiff[] {
  const diffs: SchemaDiff[] = [];
  const expectedParts = splitShape(expected);
  const actualParts = splitShape(actual);
  const expectedKinds = shapeKinds(expectedParts);
  const actualKinds = shapeKinds(actualParts);

  const from = expectedKinds.join("|");
  const to = actualKinds.join("|");

  if (from !== to) {
    const allowsSomethingNew = actualKinds.some(
      (kind) => !expectedKinds.includes(kind),
    );
    diffs.push({
      type: "TYPE_CHANGED",
      path: currentPath || "$",
      severity: allowsSomethingNew ? "breaking" : "info",
      from,
      to,
    });
  }

  // No early return above: an object that can now be null may also have
  // changed inside, and both are worth reporting.
  if (expectedParts.object && actualParts.object) {
    diffs.push(
      ...compareFields(expectedParts.object, actualParts.object, currentPath),
    );
  }

  // If either list is empty, its item shape is unknown, so there is nothing
  // to compare.
  if (expectedParts.list?.length && actualParts.list?.length) {
    const itemPath = `${currentPath || "$"}[]`;
    diffs.push(
      ...compareSchemas(expectedParts.list[0], actualParts.list[0], itemPath),
    );
  }

  return diffs;
}

// Finds removed, changed and added fields between two objects.
function compareFields(
  expected: ObjectShape,
  actual: ObjectShape,
  currentPath: string,
): SchemaDiff[] {
  const diffs: SchemaDiff[] = [];
  const pathTo = (key: string) => (currentPath ? `${currentPath}.${key}` : key);

  for (const key of Object.keys(expected)) {
    if (Object.hasOwn(actual, key)) {
      diffs.push(...compareSchemas(expected[key], actual[key], pathTo(key)));
      continue;
    }

    // Code already had to cope with a field that was sometimes missing.
    const wasOptional = splitShape(expected[key]).names.includes("undefined");
    diffs.push({
      type: "MISSING_FIELD",
      path: pathTo(key),
      severity: wasOptional ? "info" : "breaking",
    });
  }

  for (const key of Object.keys(actual)) {
    if (!Object.hasOwn(expected, key)) {
      diffs.push({ type: "NEW_FIELD", path: pathTo(key), severity: "info" });
    }
  }

  return diffs;
}
