import { concatBytes } from "./bytes";

/** The largest value a 1-byte length can hold. */
export const MAX_PREFIXED_LENGTH = 255;

/** The bytes after their length on 1 byte. The caller checks they fit in `MAX_PREFIXED_LENGTH`. */
export const lengthPrefixed = (bytes: Uint8Array): Uint8Array =>
  concatBytes(Uint8Array.of(bytes.length), bytes);
