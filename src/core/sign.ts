import { sha256 } from "@noble/hashes/sha2";
import { bigIntToFixedBytes, utf8ToBytes } from "./bytes";
import { CURVE_IMPLEMENTATIONS, SCALAR_BYTES } from "./curves";
import type { SigningKey } from "./privateKey";

/** "jwt" signs "." + payload, as Ledger Live expects. "raw" signs the payload as it is. */
export type SignFormat = "jwt" | "raw";

const signedMessageOf = (payload: string, format: SignFormat) =>
  utf8ToBytes(format === "jwt" ? `.${payload}` : payload);

/**
 * ECDSA over SHA-256 of the base64url payload, as the 64-byte r||s that Ledger Live expects.
 * Deterministic (RFC 6979), unlike the exchange-tool CLI which signs with a random nonce: both
 * signatures verify with the same public key.
 */
export function signPayload(payload: string, key: SigningKey, format: SignFormat): Uint8Array {
  const digest = sha256(signedMessageOf(payload, format));
  const curve = CURVE_IMPLEMENTATIONS[key.curve];

  // About 1 signature in 128 has r or s starting with 0x00, which some firmware rejects when it
  // converts r||s to DER. Mixing a counter into the nonce derivation gives another signature.
  for (let attempt = 0; ; attempt++) {
    const signature = curve
      .sign(digest, key.scalar, {
        prehash: false,
        lowS: true,
        extraEntropy: attempt > 0 && bigIntToFixedBytes(BigInt(attempt), SCALAR_BYTES),
      })
      .toCompactRawBytes();
    if (signature[0] !== 0 && signature[SCALAR_BYTES] !== 0) return signature;
  }
}
