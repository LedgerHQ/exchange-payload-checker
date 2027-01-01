/**
 * Folds a JSON key the way Go's `encoding/json` matches it to a struct field: without regard to
 * case, with the long s read as "s". `toLowerCase` already turns the Kelvin sign into "k".
 */
export const foldKey = (key: string): string => key.toLowerCase().replaceAll("\u017f", "s");

/** Stands for a number literal that is not plain digits, such as 1.0, 1e3 or -1. */
export class NotDigits {
  readonly kind = "not-digits";
}

export type ParsedJson = { value: unknown; exactIntegers: boolean };

const INTEGER_LITERAL_PATTERN = /^\d+$/;

/**
 * Parses JSON with every integer literal as a bigint, since `JSON.parse` alone rounds them above
 * 2^53, and every other number literal as `NotDigits`. This needs the source text that `JSON.parse`
 * gives a reviver from Chrome 114, Firefox 135 and Safari 18.4. In older browsers numbers stay
 * JavaScript numbers and `exactIntegers` is false.
 */
export function parseJson(text: string): ParsedJson {
  let exactIntegers = true;
  const value: unknown = JSON.parse(
    text,
    (_key, literal: unknown, context?: { source?: string }) => {
      if (typeof literal !== "number") return literal;
      if (context?.source === undefined) {
        exactIntegers = false;
        return literal;
      }
      return INTEGER_LITERAL_PATTERN.test(context.source)
        ? BigInt(context.source)
        : new NotDigits();
    },
  );
  return { value, exactIntegers };
}

type Scope = { keys: Set<string> | null; path: string; lastKey: string };

/**
 * The keys that occur more than once in the same object of valid JSON text, compared like Go does.
 * `JSON.parse` keeps only the last one, while Go applies every occurrence in turn, so the two can
 * read such a text differently.
 */
export function duplicateKeysOf(text: string): string[] {
  const duplicates = new Set<string>();
  const scopes: Scope[] = [];
  let expectingKey = false;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    const scope = scopes.at(-1);
    if (char === '"') {
      let end = index + 1;
      while (text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
      if (expectingKey && scope?.keys) {
        const key = JSON.parse(text.slice(index, end + 1)) as string;
        const folded = foldKey(key);
        if (scope.keys.has(folded)) duplicates.add(`${scope.path}${key}`);
        scope.keys.add(folded);
        scope.lastKey = key;
        expectingKey = false;
      }
      index = end;
    } else if (char === "{" || char === "[") {
      const path = scope?.keys ? `${scope.path}${scope.lastKey}.` : (scope?.path ?? "");
      scopes.push({ keys: char === "{" ? new Set() : null, path, lastKey: "" });
      expectingKey = char === "{";
    } else if (char === "}" || char === "]") {
      scopes.pop();
    } else if (char === ",") {
      expectingKey = Boolean(scope?.keys);
    }
  }
  return [...duplicates];
}
