import { describe, expect, it } from "vitest";
import { joinShape, splitShape } from "../shape-parts";

describe("splitShape", () => {
  it("splits a type name or a union into names", () => {
    expect(splitShape("number")).toEqual({ names: ["number"] });
    expect(splitShape("null|number")).toEqual({ names: ["null", "number"] });
  });

  it("puts an object or a list in its own part", () => {
    expect(splitShape({ id: "string" })).toEqual({
      names: [],
      object: { id: "string" },
    });
    expect(splitShape(["string"])).toEqual({ names: [], list: ["string"] });
    expect(splitShape([])).toEqual({ names: [], list: [] });
  });

  it("takes an $anyOf apart", () => {
    expect(
      splitShape({ $anyOf: ["null|string", { id: "string" }, ["number"]] }),
    ).toEqual({
      names: ["null", "string"],
      object: { id: "string" },
      list: ["number"],
    });
  });
});

describe("joinShape", () => {
  it("joins names without repeats, in alphabetical order", () => {
    expect(joinShape({ names: ["string", "null", "string"] })).toEqual(
      "null|string",
    );
  });

  it("returns an object or a list on its own unchanged", () => {
    expect(joinShape({ names: [], object: { id: "string" } })).toEqual({
      id: "string",
    });
    expect(joinShape({ names: [], list: [] })).toEqual([]);
  });

  it("uses $anyOf for a mix, in a fixed order", () => {
    expect(
      joinShape({
        list: ["number"],
        object: { id: "string" },
        names: ["null"],
      }),
    ).toEqual({ $anyOf: ["null", { id: "string" }, ["number"]] });
    expect(joinShape({ names: [], object: {}, list: [] })).toEqual({
      $anyOf: [{}, []],
    });
  });
});
