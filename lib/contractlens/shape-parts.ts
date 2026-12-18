import type { AnyOfShape, JsonSchemaShape, ObjectShape } from "./types";

// Every shape, however it is written, can be described by three parts. Merging
// and comparing both work on these parts, so they agree on what a shape means.
//
//   "null|number"                     -> names: ["null", "number"]
//   { id: "string" }                  -> names: [], object: { id: "string" }
//   ["string"]                        -> names: [], list: ["string"]
//   { $anyOf: ["null", { a: "x" }] }  -> names: ["null"], object: { a: "x" }
export type ShapeParts = {
  names: string[];
  object?: ObjectShape;
  list?: JsonSchemaShape[];
};

// Known limit: an API object whose only field is called $anyOf and holds a
// list would be mistaken for this format.
export function isAnyOfShape(shape: JsonSchemaShape): shape is AnyOfShape {
  return (
    typeof shape === "object" &&
    !Array.isArray(shape) &&
    Object.keys(shape).length === 1 &&
    Array.isArray(shape.$anyOf)
  );
}

// Takes a shape apart.
export function splitShape(shape: JsonSchemaShape): ShapeParts {
  if (typeof shape === "string") {
    // A plain name like "number" has no "|", so split gives ["number"].
    return { names: shape.split("|") };
  }

  if (Array.isArray(shape)) {
    return { names: [], list: shape };
  }

  // Checked before plain objects, because an $anyOf is also an object.
  if (isAnyOfShape(shape)) {
    const parts: ShapeParts = { names: [] };

    for (const entry of shape.$anyOf) {
      const entryParts = splitShape(entry);
      parts.names.push(...entryParts.names);
      parts.object ??= entryParts.object;
      parts.list ??= entryParts.list;
    }
    return parts;
  }

  return { names: [], object: shape };
}

// Puts a shape back together in its simplest form. The opposite of splitShape.
export function joinShape({
  names,
  object,
  list,
}: ShapeParts): JsonSchemaShape {
  const entries: JsonSchemaShape[] = [];

  if (names.length > 0) {
    const union = [...new Set(names)].sort().join("|");
    // TypeScript cannot check a string built at runtime, so we tell it. The
    // names only ever come from splitShape, so each one is a real type name.
    entries.push(union as JsonSchemaShape);
  }
  if (object) entries.push(object);
  if (list) entries.push(list);

  // One kind needs no wrapper: "number", { id: "string" } or ["string"].
  return entries.length === 1 ? entries[0] : { $anyOf: entries };
}

// Every kind of value a shape allows, in alphabetical order. For example, an
// object that is sometimes null gives ["null", "object"].
export function shapeKinds({ names, object, list }: ShapeParts): string[] {
  const kinds = [...names];
  if (object) kinds.push("object");
  if (list) kinds.push("array");
  return kinds.sort();
}
