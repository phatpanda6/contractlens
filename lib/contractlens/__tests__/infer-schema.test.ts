import { describe, expect, it } from "vitest";
import { inferSchema, mergeShapes } from "../infer-schema";
import type { JsonSchemaShape } from "../types";

// The rules for merging two shapes. mergeShapes is used to describe a list by
// all of its items, so each case here is something that can happen when two
// items in a list differ.
describe("mergeShapes", () => {
  it("keeps a primitive the same when both sides match", () => {
    expect(mergeShapes("number", "number")).toEqual("number");
  });

  it("still normalises equal unions even if their names are out of order", () => {
    expect(mergeShapes("string|number", "string|number")).toBe("number|string");
  });

  it("joins two different primitives into a union", () => {
    expect(mergeShapes("number", "string")).toEqual("number|string");
  });

  it("writes union parts in alphabetical order whichever side comes first", () => {
    expect(mergeShapes("string", "number")).toEqual("number|string");
    expect(mergeShapes("number", "null")).toEqual("null|number");
  });

  it("adds to an existing union without repeating a part", () => {
    expect(mergeShapes("number|string", "null")).toEqual("null|number|string");
    expect(mergeShapes("number|string", "string")).toEqual("number|string");
    expect(mergeShapes("null|number", "number|string")).toEqual(
      "null|number|string",
    );
  });

  it("keeps every key when merging two objects", () => {
    expect(mergeShapes({ a: "string" }, { b: "number" })).toEqual({
      a: "string|undefined",
      b: "number|undefined",
    });
  });

  it("marks a key found in only one object as sometimes missing", () => {
    expect(
      mergeShapes({ id: "string", discount: "number" }, { id: "string" }),
    ).toEqual({ id: "string", discount: "number|undefined" });
  });

  it("keeps a key that is already sometimes missing as it is", () => {
    expect(mergeShapes({ d: "number|undefined" }, {})).toEqual({
      d: "number|undefined",
    });
  });

  it("keeps the inner fields of a nested object that is sometimes missing", () => {
    expect(mergeShapes({ author: { name: "string" } }, {})).toEqual({
      author: { $anyOf: ["undefined", { name: "string" }] },
    });
  });

  it("handles field names that every JavaScript object inherits", () => {
    expect(
      mergeShapes(
        { id: "number" },
        Object.fromEntries<JsonSchemaShape>([
          ["constructor", "string"],
          ["toString", "string"],
        ]),
      ),
    ).toEqual({
      id: "number|undefined",
      constructor: "string|undefined",
      toString: "string|undefined",
    });
  });

  it("merges nested objects field by field", () => {
    expect(
      mergeShapes(
        { user: { name: "string" } },
        { user: { name: "string", age: "number" } },
      ),
    ).toEqual({ user: { name: "string", age: "number|undefined" } });
  });

  it("merges the items of two lists", () => {
    expect(mergeShapes(["number"], ["string"])).toEqual(["number|string"]);
    expect(
      mergeShapes([{ id: "string" }], [{ id: "string", tag: "string" }]),
    ).toEqual([{ id: "string", tag: "string|undefined" }]);
  });

  it("ignores an empty list when merging with a non-empty one", () => {
    expect(mergeShapes([], ["string"])).toEqual(["string"]);
    expect(mergeShapes(["string"], [])).toEqual(["string"]);
    expect(mergeShapes([], [])).toEqual([]);
  });

  it("keeps the inner shape of an object or a list mixed with something else", () => {
    expect(mergeShapes({ id: "string" }, "null")).toEqual({
      $anyOf: ["null", { id: "string" }],
    });
    expect(mergeShapes(["number"], "null")).toEqual({
      $anyOf: ["null", ["number"]],
    });
    expect(mergeShapes({ id: "string" }, ["number"])).toEqual({
      $anyOf: [{ id: "string" }, ["number"]],
    });
  });

  it("merges into the object and names an $anyOf already has", () => {
    expect(
      mergeShapes({ $anyOf: ["null", { id: "string" }] }, { id: "number" }),
    ).toEqual({ $anyOf: ["null", { id: "number|string" }] });
    expect(
      mergeShapes({ $anyOf: ["null", { id: "string" }] }, "undefined"),
    ).toEqual({ $anyOf: ["null|undefined", { id: "string" }] });
  });

  it("gives the same result when a and b are swapped", () => {
    const pairs: [
      Parameters<typeof mergeShapes>[0],
      Parameters<typeof mergeShapes>[1],
    ][] = [
      ["number", "string"],
      ["null|number", "string"],
      [{ id: "string", discount: "number" }, { id: "string" }],
      [{ id: "string" }, "null"],
      [[], ["string"]],
      [[{ a: "number" }], [{ b: "string" }]],
    ];
    for (const [a, b] of pairs) {
      expect(mergeShapes(a, b)).toEqual(mergeShapes(b, a));
    }
  });
});

// Every possible order of a list of items.
function orderings(items: unknown[]): unknown[][] {
  if (items.length < 2) return [items];
  return items.flatMap((item, index) =>
    orderings([...items.slice(0, index), ...items.slice(index + 1)]).map(
      (rest) => [item, ...rest],
    ),
  );
}

// Lists are described by all of their items merged together.
describe("inferSchema with lists", () => {
  it("keeps a single nested item's shape without marking fields optional", () => {
    expect(inferSchema([{ tags: ["sale"], price: 1 }])).toEqual([
      { tags: ["string"], price: "number" },
    ]);
  });

  it("keeps earlier differences when the final item adds a field", () => {
    const items = [{ price: 1 }, { price: "2" }, { price: 3, sale: true }];
    expect(inferSchema(items)).toEqual([
      { price: "number|string", sale: "boolean|undefined" },
    ]);
  });

  it("describes a list by all of its items, not just the first", () => {
    const result = inferSchema([
      { id: "p_1", price: 10 },
      { id: "p_2", price: "20" },
    ]);
    expect(result).toEqual([{ id: "string", price: "number|string" }]);
  });

  it("marks a field missing from some items as sometimes missing", () => {
    const result = inferSchema([
      { title: "Hoodie", discount: 5 },
      { title: "Cap" },
    ]);
    expect(result).toEqual([{ title: "string", discount: "number|undefined" }]);
  });

  it("finds a change in a later item", () => {
    const result = inferSchema([
      { title: "A" },
      { title: "B" },
      { title: "C" },
      { title: 4 },
    ]);
    expect(result).toEqual([{ title: "number|string" }]);
  });

  it("handles a list of lists", () => {
    expect(inferSchema([[1], ["a"]])).toEqual([["number|string"]]);
    expect(inferSchema([[], [1]])).toEqual([["number"]]);
  });

  it("handles a list that contains null", () => {
    expect(inferSchema([1, null])).toEqual(["null|number"]);
    expect(inferSchema([{ id: "a" }, null])).toEqual([
      { $anyOf: ["null", { id: "string" }] },
    ]);
  });

  it("gives the same result whatever order the items are in", () => {
    const items = [
      { a: 1 },
      { a: "x", b: [1] },
      null,
      { b: [] },
      { a: { c: true } },
    ];
    const expected = inferSchema(items);
    for (const ordering of orderings(items)) {
      expect(inferSchema(ordering)).toEqual(expected);
    }
  });
});

describe("inferSchema", () => {
  it("returns string for a string value", () => {
    const result = inferSchema("hello");
    expect(result).toEqual("string");
  });

  it("returns number for a number value", () => {
    const result = inferSchema(123);
    expect(result).toEqual("number");
  });

  it("returns boolean for a boolean value", () => {
    const result = inferSchema(true);
    expect(result).toEqual("boolean");
  });

  it("returns null for a null value", () => {
    const result = inferSchema(null);
    expect(result).toEqual("null");
  });

  it("returns undefined for an undefined value", () => {
    const result = inferSchema(undefined);
    expect(result).toEqual("undefined");
  });

  it("returns an empty schema for an empty array", () => {
    const result = inferSchema([]);
    expect(result).toEqual([]);
  });

  it("returns the item schema for an array of primitive values", () => {
    const result = inferSchema(["sale", "new"]);
    expect(result).toEqual(["string"]);
  });

  it("returns a schema for a simple object", () => {
    const result = inferSchema({ id: "p_123", price: 89.99 });
    expect(result).toEqual({ id: "string", price: "number" });
  });

  it("returns a schema for a nested object", () => {
    const result = inferSchema({ user: { name: "James" } });
    expect(result).toEqual({ user: { name: "string" } });
  });

  it("returns the item schema for an array of objects", () => {
    const result = inferSchema([{ id: "p_123" }]);
    expect(result).toEqual([{ id: "string" }]);
  });

  it("records mixed item types as a union", () => {
    const result = inferSchema(["sale", 123, true]);
    expect(result).toEqual(["boolean|number|string"]);
  });
});
