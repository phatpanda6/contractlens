import { expect, it } from "vitest";
import { inferSchema } from "../lib/contractlens/infer-schema";
import { jsonEvidence } from "./json-evidence";

it("matches the full path, including escaped keys and empty containers", () => {
  const view = jsonEvidence(
    { billing: { price: 2 }, empty: [], shipping: { price: 4, 'a"b': {} } },
    false,
  );
  expect(view.paths.get("billing.price")).toEqual([2]);
  expect(view.paths.get("shipping.price")).toEqual([6]);
  expect(view.paths.get('shipping.a"b')).toEqual([7]);
});

it("indexes nested lists and all present occurrences, not missing items", () => {
  const data = [{ items: [[{ price: 2 }, {}, { price: "4" }]] }];
  const { lines, paths } = jsonEvidence(data, false);
  expect(paths.get("$[].items[][].price")?.map((i) => lines[i].trim())).toEqual(
    ['"price": 2', '"price": "4"'],
  );
  expect(paths.get("$")).toEqual([0]);
  expect(paths.get("$[].items[][]")).toHaveLength(3);
});

it("skips schema-only union wrappers, not literal $anyOf response fields", () => {
  const value = { items: [null, { price: 1 }] };
  const schema = jsonEvidence(inferSchema(value), true);
  expect(schema.paths.get("items[]")).toHaveLength(1);
  expect(schema.lines[schema.paths.get("items[].price")![0]]).toContain(
    '"price": "number"',
  );
  expect(
    jsonEvidence({ $anyOf: [{ price: 1 }] }, false).paths.has("$anyOf[].price"),
  ).toBe(true);
  expect(
    jsonEvidence(inferSchema([null, [{ price: 1 }]]), true).paths.has(
      "$[][].price",
    ),
  ).toBe(true);
});

it("does not guess when literal names collide with path syntax", () => {
  const { paths } = jsonEvidence(
    { "a.b": 2, a: { b: 1 }, "items[]": 1, items: [2], $: true },
    false,
  );
  expect(paths.has("a.b")).toBe(false);
  expect(paths.has("items[]")).toBe(false);
  expect(paths.has("$")).toBe(false);
});

it("can locate a match beyond the initial 200 lines without changing copied JSON", () => {
  const data = { items: Array(230).fill(0), tail: 3 };
  const { json, lines, paths } = jsonEvidence(data, false);
  expect(json).toBe(JSON.stringify(data, null, 2));
  expect(paths.get("tail")).toEqual([233]);
  expect(lines[233]).toContain('"tail": 3');
});
