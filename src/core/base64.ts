/** The names the exchange-tool CLI prints for the encoding it detected. */
export type Base64Format = "RawUrl" | "Url" | "RawStd" | "Std";

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const COMMON = `${UPPER}${UPPER.toLowerCase()}0123456789`;
const URL_ALPHABET = `${COMMON}-_`;
const STD_ALPHABET = `${COMMON}+/`;

/** Decodes like Go's `encoding/base64`: line breaks are skipped, padding is all or nothing. */
function decode(text: string, alphabet: string, padded: boolean): Uint8Array | null {
  const clean = text.replace(/[\r\n]/g, "");
  if (padded && clean.length % 4 !== 0) return null;
  const data = padded ? clean.replace(/={1,2}$/, "") : clean;
  if (data.length % 4 === 1) return null;

  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of data) {
    const value = alphabet.indexOf(char);
    if (value === -1) return null;
    buffer = ((buffer << 6) | value) & 0xfff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

const ATTEMPTS: { format: Base64Format; alphabet: string; padded: boolean }[] = [
  { format: "RawUrl", alphabet: URL_ALPHABET, padded: false },
  { format: "Url", alphabet: URL_ALPHABET, padded: true },
  { format: "RawStd", alphabet: STD_ALPHABET, padded: false },
  { format: "Std", alphabet: STD_ALPHABET, padded: true },
];

/** Tries the four base64 variants in the order of the CLI and returns the first that decodes. */
export function cascadeDecodeBase64(
  text: string,
): { bytes: Uint8Array; format: Base64Format } | null {
  for (const { format, alphabet, padded } of ATTEMPTS) {
    const bytes = decode(text, alphabet, padded);
    if (bytes) return { bytes, format };
  }
  return null;
}

export const isStandardBase64 = (format: Base64Format) => format === "RawStd" || format === "Std";
