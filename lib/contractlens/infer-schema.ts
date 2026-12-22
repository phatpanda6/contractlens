import { joinShape, splitShape } from "./shape-parts";
import type { JsonSchemaShape, ObjectShape } from "./types";

// Merges two objects field by field. A field found in only one of them is
// merged with "undefined", which records that it is sometimes missing.
function mergeObjects(a: ObjectShape, b: ObjectShape): ObjectShape {
  const merged: ObjectShape = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

  for (const key of keys) {
    // hasOwn, not "in": "in" also finds names every object inherits, such as
    // "constructor".
    const inA = Object.hasOwn(a, key) ? a[key] : "undefined";
    const inB = Object.hasOwn(b, key) ? b[key] : "undefined";
    merged[key] = mergeShapes(inA, inB);
  }
  return merged;
}

// Merges two lists. An empty list says nothing about its items, so it adds
// nothing.
function mergeLists(a: JsonSchemaShape[], b: JsonSchemaShape[]) {
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  return [mergeShapes(a[0], b[0])];
}

// Merges two shapes into one that describes both, keeping everything each side
// can contain. Used to describe a list by all of its items. The order of a and
// b does not change what the result means.
export function mergeShapes(
  a: JsonSchemaShape,
  b: JsonSchemaShape,
): JsonSchemaShape {
  // Matching single types need no merge. Unions still need normalising.
  if (a === b && typeof a === "string" && !a.includes("|")) return a;

  const partsA = splitShape(a);
  const partsB = splitShape(b);

  return joinShape({
    names: [...partsA.names, ...partsB.names],
    // Merge when both sides have one, otherwise keep whichever exists.
    object:
      partsA.object && partsB.object
        ? mergeObjects(partsA.object, partsB.object)
        : (partsA.object ?? partsB.object),
    list:
      partsA.list && partsB.list
        ? mergeLists(partsA.list, partsB.list)
        : (partsA.list ?? partsB.list),
  });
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
