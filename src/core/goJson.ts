const ESCAPED_BY_GO = /[<>&\u2028\u2029]/g;

/**
 * Rewrites JSON text the way Go's `encoding/json` writes it in the exchange-tool CLI: "<", ">", "&"
 * and the two Unicode line separators are escaped. They only occur inside strings.
 */
export const toGoJson = (json: string): string =>
  json.replace(ESCAPED_BY_GO, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);

export const goJsonString = (text: string): string => toGoJson(JSON.stringify(text));
