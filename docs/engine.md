# Core engine

Part of the [ContractLens README](../README.md).

## Core Engine

The core engine lives in `lib/contractlens`.

```text
lib/contractlens/
  types.ts
  shape-parts.ts
  infer-schema.ts
  compare-schemas.ts
  format-diff.ts
  compare-responses.ts
  __tests__/
```

### `inferSchema()`

`inferSchema()` takes real API response data and returns a simplified schema shape.

Example:

```ts
inferSchema({
  id: "p_123",
  title: "Nike Hoodie",
  price: 89.99,
});
```

Returns:

```ts
{
  id: "string",
  title: "string",
  price: "number",
}
```

#### Lists

A list is described by all of its items merged into one shape:

| Items | Schema |
|---|---|
| `[1, 2]` | `["number"]` |
| `[1, "a"]` | `["number\|string"]` |
| `[{ id: 1, tag: "a" }, { id: 2 }]` | `[{ id: "number", tag: "string\|undefined" }]` |
| `[{ name: "A" }, null]` | `[{ $anyOf: ["null", { name: "string" }] }]` |
| `[]` | `[]` (item shape unknown) |

`undefined` in a union means "sometimes missing". `$anyOf` is used when a union includes an object or a list, so the inner fields are kept and can still be compared.

Merging works in three steps: split each shape into type names, an object and a list (`splitShape()`), combine the matching parts, and join them back together (`joinShape()`).

An API object whose only field is called `$anyOf` and holds a list would be mistaken for this format.

### `compareSchemas()`

`compareSchemas()` compares an expected baseline schema against a latest actual schema.

Example:

```ts
compareSchemas(
  { id: "string", title: "string", price: "number" },
  { id: "string", name: "string", price: "string" },
);
```

Returns:

```ts
[
  { type: "MISSING_FIELD", path: "title", severity: "breaking" },
  {
    type: "TYPE_CHANGED",
    path: "price",
    severity: "breaking",
    from: "number",
    to: "string",
  },
  { type: "NEW_FIELD", path: "name", severity: "info" },
]
```

### `formatDiff()`

`formatDiff()` turns structured diffs into readable messages.

Example:

```ts
formatDiff([
  { type: "MISSING_FIELD", path: "title", severity: "breaking" },
]);
```

Returns:

```ts
["`title` is missing"]
```

### `compareResponses()`

`compareResponses()` takes two parsed responses, runs the functions above, and summarises the result. The compare command and the skill both use it.

Example:

```ts
compareResponses({ price: 89.99 }, { price: "89.99" });
```

Returns:

```ts
{
  verdict: "breaking",
  counts: { breaking: 1, info: 0, total: 1 },
  diffs: [
    {
      type: "TYPE_CHANGED",
      path: "price",
      severity: "breaking",
      from: "number",
      to: "string",
    },
  ],
}
```

## Change Classification

One rule: a change is breaking if the new response can contain a kind of value the old one never could.

Breaking changes:

- Removed field
- Type changed
- Field that can now be `null`, missing or another type

Informational changes:

- New field added
- Field that can now contain fewer kinds of value, such as `null|number` becoming `number`
- Removed field that was already sometimes missing

Baselines saved before lists were merged describe the first item only. They still work, but the first check may report differences in later items that were always there.

The product treats new fields as informational because existing frontend code can usually ignore extra response fields.
