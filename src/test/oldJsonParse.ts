import { vi } from "vitest";

/** Makes `JSON.parse` call a reviver without the source text, like browsers before 2023-2025. */
export function withoutSourceText() {
  const parse = JSON.parse;
  vi.spyOn(JSON, "parse").mockImplementation((text, reviver) =>
    parse(text, reviver && ((key, value) => reviver.call(undefined, key, value))),
  );
}
