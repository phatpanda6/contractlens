// ContractLens uses a simplified schema format focused on response shape drift,
// not the full JSON Schema specification.
export type PrimitiveSchema =
  "string" | "number" | "boolean" | "null" | "undefined";

// Two or more type names joined by "|" in alphabetical order, for example
// "number|string". Used when items in a list disagree, and "undefined" in a
// union means "sometimes missing".
export type UnionSchema = `${PrimitiveSchema}|${string}`;

export type ObjectShape = { [key: string]: JsonSchemaShape };

// Used when a union includes an object or a list, so their inner shape is
// kept. For example, an author that is sometimes null:
//   { "$anyOf": ["null", { "name": "string" }] }
// The order is fixed: type names, then the object, then the list. There is at
// most one of each, because two objects are merged into one.
export type AnyOfShape = { $anyOf: JsonSchemaShape[] };

// A response shape can be a primitive type, a union of type names, an object
// with nested shapes, an array whose item shape is another JsonSchemaShape,
// or an $anyOf that mixes these. An $anyOf is itself an object, so ObjectShape
// already covers it; isAnyOfShape in shape-parts.ts tells them apart.
// For an array, the item shape describes all items merged together.
export type JsonSchemaShape =
  PrimitiveSchema | UnionSchema | ObjectShape | JsonSchemaShape[];

export type DiffSeverity = "breaking" | "info";

export type DiffType = "MISSING_FIELD" | "NEW_FIELD" | "TYPE_CHANGED";

// Represents one detected difference between a baseline schema and a later schema.
export type SchemaDiff = {
  type: DiffType;
  path: string;
  severity: DiffSeverity;
  from?: string;
  to?: string;
};
