import { describe, expect, it } from "vitest";
import { withoutSourceText } from "../test/oldJsonParse";
import { NotDigits, duplicateKeysOf, parseJson } from "./json";

describe("parseJson", () => {
  it("reads integer literals exactly and marks other number literals", () => {
    expect(parseJson('{ "a": 18446744073709551615, "b": 1e3, "c": [1.0, -1], "d": "1" }')).toEqual({
      value: {
        a: 18446744073709551615n,
        b: new NotDigits(),
        c: [new NotDigits(), new NotDigits()],
        d: "1",
      },
      exactIntegers: true,
    });
  });

  it("keeps plain numbers in a browser that does not give the source text", () => {
    withoutSourceText();

    expect(parseJson('{ "a": 1150, "b": 1e3 }')).toEqual({
      value: { a: 1150, b: 1000 },
      exactIntegers: false,
    });
  });
});

describe("duplicateKeysOf", () => {
  it.each([
    ["{}", []],
    ['{ "a": 1, "b": { "a": 2 } }', []],
    ['{ "a": 1, "A": 2 }', ["A"]],
    ['{ "a": { "x": 1, "X": 2 }, "b": [{ "x": 1 }, { "x": 2 }] }', ["a.X"]],
    ['{ "s": 1, "\\u017f": 2 }', ["\u017f"]],
    ['{ "a": "\\"a\\":", "b": "}", "a": 3 }', ["a"]],
    ['{ "list": [{ "k": 1, "k": 2 }] }', ["list.k"]],
  ])("finds the repeated keys of %s", (text, keys) => {
    expect(duplicateKeysOf(text)).toEqual(keys);
  });
});
