// ContractLens uses a simplified schema format focused on response shape drift,
// not the full JSON Schema specification.
export type PrimitiveSchema =
  | "string"
  | "number"
  | "boolean"
  | "null"
  | "undefined";

// Two or more type names joined by "|" in alphabetical order, for example
// "number|string" or "null|object". Used when items in a list disagree,
// and "undefined" in a union means "sometimes missing".
export type UnionSchema = `${PrimitiveSchema | "object" | "array"}|${string}`;

// A response shape can be a primitive type, a union of type names, an object
// with nested shapes, or an array whose item shape is another JsonSchemaShape.
// For an array, the item shape describes all items merged together.
export type JsonSchemaShape =
  | PrimitiveSchema
  | UnionSchema
  | { [key: string]: JsonSchemaShape }
  | JsonSchemaShape[]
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
