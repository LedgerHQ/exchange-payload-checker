import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";

export { bytesToHex, concatBytes, utf8ToBytes };

// No repeated group: a regular expression with one overflows the stack on a long nonce.
const HEX_PATTERN = /^[0-9a-fA-F]*$/;

export const parseHex = (hex: string): Uint8Array | null =>
  hex.length % 2 === 0 && HEX_PATTERN.test(hex) ? hexToBytes(hex) : null;

const toBinaryString = (bytes: Uint8Array) =>
  Array.from(bytes, byte => String.fromCharCode(byte)).join("");

/** Base64url with "=" padding, like Go's `base64.URLEncoding` used by the exchange-tool CLI. */
export const toPaddedBase64Url = (bytes: Uint8Array): string =>
  btoa(toBinaryString(bytes)).replaceAll("+", "-").replaceAll("/", "_");

export function parseBase64(text: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(text), char => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Minimal big-endian bytes, empty for 0, like Go's `big.Int.Bytes`. */
export function bigIntToBytes(value: bigint): Uint8Array {
  if (value === 0n) return new Uint8Array();
  const hex = value.toString(16);
  return hexToBytes(hex.length % 2 === 0 ? hex : `0${hex}`);
}

/** Big-endian bytes left-padded with zeros to `length`. */
export const bigIntToFixedBytes = (value: bigint, length: number): Uint8Array =>
  hexToBytes(value.toString(16).padStart(length * 2, "0"));
