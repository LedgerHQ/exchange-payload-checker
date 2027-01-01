/** mulberry32: a seeded generator, so a failing case can be replayed. */
export function randomSource(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const below = (max: number) => Math.floor(next() * max);
  const bytes = (length: number) => Uint8Array.from({ length }, () => below(256));
  const text = (alphabet: string[]) =>
    Array.from({ length: below(40) }, () => alphabet[below(alphabet.length)]).join("");
  return { below, bytes, text };
}

export const TEXT_ALPHABET = [..."abcXYZ019 .:/@_-+\"\\<>&'\n\t", "é", "€", "😀", "中"];
