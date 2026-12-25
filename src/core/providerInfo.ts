import { bytesToHex, concatBytes, utf8ToBytes } from "./bytes";
import type { Curve } from "./curves";
import { signWithLedgerTestKey } from "./ledgerTestKey";
import { MAX_PREFIXED_LENGTH, lengthPrefixed } from "./lengthPrefixed";
import type { Parsed } from "./parsed";
import type { PublicKey } from "./publicKey";
import { isAscii, surroundingSpaceWarnings } from "./textWarnings";

/** Version 2 adds the code of the curve to the signed message, version 1 signs the name and key only. */
export type ProviderInfoVersion = 1 | 2;

const CURVE_CODES: Record<Curve, number> = { secp256k1: 0x00, secp256r1: 0x01 };

// MIN_PARTNER_NAME_LENGHT and MAX_PARTNER_NAME_LENGHT of the Exchange app.
const APP_NAME_LENGTHS = { min: 3, max: 15 };

/** `error` when the name cannot be signed, `warnings` when the device could refuse it. */
export function checkProviderName(name: string): { error?: string; warnings: string[] } {
  const { length } = utf8ToBytes(name);
  if (length > MAX_PREFIXED_LENGTH) {
    return {
      error: `The name is ${length} bytes: its length is written on 1 byte, so the maximum is ${MAX_PREFIXED_LENGTH}.`,
      warnings: [],
    };
  }
  const warnings: string[] = [];
  if (length < APP_NAME_LENGTHS.min || length > APP_NAME_LENGTHS.max) {
    warnings.push(
      `The name is ${length} bytes: the Exchange app only accepts ${APP_NAME_LENGTHS.min} to ${APP_NAME_LENGTHS.max}.`,
    );
  }
  if (!isAscii(name)) {
    warnings.push(
      "The name is not ASCII: Ledger Live sends the name as ASCII, so the Exchange app would not verify this signature.",
    );
  }
  return { warnings: [...warnings, ...surroundingSpaceWarnings("name", name)] };
}

export type SignedProviderInfo = {
  /** The signed message in hex: what the CLI logs as "APDU to sign". */
  apdu: string;
  /** The DER signature in hex, made with the Ledger test key. */
  signature: string;
  warnings: string[];
};

/**
 * Signs a provider name and public key like `exchange-tool sign` (version 2) and `exchange-tool
 * cal`: the message is the same, the signature differs because the CLI signs with a random nonce.
 */
export function signProviderInfo(
  name: string,
  publicKey: PublicKey,
  version: ProviderInfoVersion,
): Parsed<SignedProviderInfo> {
  const { error, warnings } = checkProviderName(name);
  if (error) return { error };

  const message = concatBytes(
    lengthPrefixed(utf8ToBytes(name)),
    version > 1 ? Uint8Array.of(CURVE_CODES[publicKey.curve]) : new Uint8Array(),
    publicKey.point,
  );
  return {
    value: {
      apdu: bytesToHex(message),
      signature: bytesToHex(signWithLedgerTestKey(message)),
      warnings,
    },
  };
}
