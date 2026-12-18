import type { JsonSchemaShape } from "./types";

// Merges two shapes into one that describes both. Used to describe a list by
// all of its items instead of only the first one.
//
// Rules (from the plan in the feature/array-inference work):
//
// | a                | b                  | merged                                  |
// |------------------|--------------------|-----------------------------------------|
// | "number"         | "number"           | "number"                                |
// | "number"         | "string"           | "number|string"                         |
// | object           | object             | every key from both; a key only in one  |
// |                  |                    | becomes "<shape>|undefined"             |
// | list             | list               | a list of the merged items; an empty    |
// |                  |                    | list adds nothing                       |
// | object or list   | a primitive        | a union of type names, e.g. "null|object"|
//
// - Union parts are unique and in alphabetical order: "null|number", never
//   "number|null". Merging into an existing union adds to it.
// - The order of a and b must not change the result.
//
// The tests in __tests__/infer-schema.test.ts describe every rule. Run them with:
//   npx vitest run lib/contractlens/__tests__/infer-schema.test.ts

// Is this shape an object (not a list and not a type name)?
// Lists are also typeof "object" in JavaScript, so they are excluded.
function isObjectShape(
  shape: JsonSchemaShape,
): shape is { [key: string]: JsonSchemaShape } {
  return typeof shape === "object" && !Array.isArray(shape);
}

// Splits a shape into its type names.
//   "number"      -> ["number"]
//   "null|number" -> ["null", "number"]
//   a list        -> ["array"]
//   an object     -> ["object"]
function typeNames(shape: JsonSchemaShape): string[] {
  if (Array.isArray(shape)) {
    return ["array"];
  }

  if (isObjectShape(shape)) {
    return ["object"];
  }

  // A plain name like "number" has no "|", so split gives ["number"].
  return shape.split("|");
}

// Joins type names into one union: no repeats, alphabetical, joined by "|".
//   ["string", "number", "string"] -> "number|string"
function joinTypeNames(names: string[]): JsonSchemaShape {
  const unique = [...new Set(names)].sort();

  // TypeScript cannot check that a string built at runtime matches the
  // UnionSchema pattern, so we tell it. Every part came from typeNames, so
  // each one is a real type name.
  return unique.join("|") as JsonSchemaShape;
}

export function mergeShapes(
  a: JsonSchemaShape,
  b: JsonSchemaShape,
): JsonSchemaShape {
  // Step 1: both are lists.
  if (Array.isArray(a) && Array.isArray(b)) {
    // An empty list tells us nothing about item shape, so it adds nothing.
    if (a.length === 0) {
      return b;
    }
    if (b.length === 0) {
      return a;
    }
    return [mergeShapes(a[0], b[0])];
  }

  // Step 2: both are objects.
  if (isObjectShape(a) && isObjectShape(b)) {
    const merged: { [key: string]: JsonSchemaShape } = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

    for (const key of keys) {
      const inA = key in a;
      const inB = key in b;

      if (inA && inB) {
        merged[key] = mergeShapes(a[key], b[key]);
      } else {
        // The key exists in only one object, so in the list it is
        // sometimes missing.
        merged[key] = mergeShapes(inA ? a[key] : b[key], "undefined");
      }
    }
    return merged;
  }

  // Step 3: both are the same type name.
  if (typeof a === "string" && a === b) {
    return a;
  }

  // Step 4: anything else becomes a union of type names.
  return joinTypeNames([...typeNames(a), ...typeNames(b)]);
}

// Infers a simplified type-shape from real API response data.
export function inferSchema(value: unknown): JsonSchemaShape {
  // null and arrays must be checked before objects because both are reported
  // as "object" by JavaScript's typeof operator.
  if (value === null) {
    return "null";
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return [];
    }

    // Describe the list by ALL of its items: infer each item, then merge the
    // shapes one at a time, starting from the first item's shape.
    const itemShape = value
      .map((item) => inferSchema(item))
      .reduce((merged, shape) => mergeShapes(merged, shape));

    return [itemShape];
  }

  if (typeof value === "object") {
    const objectValue = value as Record<string, unknown>;
    const schema: { [key: string]: JsonSchemaShape } = {};

    for (const key in objectValue) {
      schema[key] = inferSchema(objectValue[key]);
    }
    return schema;
  }

  if (typeof value === "string") {
    return "string";
  }

  if (typeof value === "number") {
    return "number";
  }

  if (typeof value === "boolean") {
    return "boolean";
  }

  if (typeof value === "undefined") {
    return "undefined";
  }

  return "undefined";
}
