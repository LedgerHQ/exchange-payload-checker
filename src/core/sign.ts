import { sha256 } from "@noble/hashes/sha2";
import { bigIntToFixedBytes, utf8ToBytes } from "./bytes";
import { CURVE_IMPLEMENTATIONS, SCALAR_BYTES } from "./curves";
import type { SigningKey } from "./privateKey";

/** "jwt" signs "." + payload, as Ledger Live expects. "raw" signs the payload as it is. */
export type SignFormat = "jwt" | "raw";

const signedMessageOf = (payload: string, format: SignFormat) =>
  utf8ToBytes(format === "jwt" ? `.${payload}` : payload);

type Encoding = "toCompactRawBytes" | "toDERRawBytes";

/**
 * Deterministic ECDSA (RFC 6979, low S) over SHA-256 of the message. While `isAccepted` refuses the
 * signature, mixes a counter into the nonce derivation to get another one for the same message.
 */
function sign(
  message: Uint8Array,
  key: SigningKey,
  encoding: Encoding,
  isAccepted: (signature: Uint8Array) => boolean,
): Uint8Array {
  const digest = sha256(message);
  const curve = CURVE_IMPLEMENTATIONS[key.curve];

  for (let attempt = 0; ; attempt++) {
    const signature = curve.sign(digest, key.scalar, {
      prehash: false,
      lowS: true,
      extraEntropy: attempt > 0 && bigIntToFixedBytes(BigInt(attempt), SCALAR_BYTES),
    });
    const bytes = signature[encoding]();
    if (isAccepted(bytes)) return bytes;
  }
}

/**
 * The signature of a base64url payload, as the 64-byte r||s that Ledger Live expects. Deterministic,
 * unlike the exchange-tool CLI which signs with a random nonce: both signatures verify with the
 * same public key.
 */
export const signPayload = (payload: string, key: SigningKey, format: SignFormat): Uint8Array =>
  // About 1 signature in 128 has r or s starting with 0x00, which some firmware rejects when it
  // converts r||s to DER.
  sign(
    signedMessageOf(payload, format),
    key,
    "toCompactRawBytes",
    signature => signature[0] !== 0 && signature[SCALAR_BYTES] !== 0,
  );

/** MIN_DER_SIGNATURE_LENGTH of the Exchange app. A shorter one comes from a short r or s. */
const MIN_DER_SIGNATURE_LENGTH = 67;

export const isLongEnoughForDevice = (derSignature: Uint8Array): boolean =>
  derSignature.length >= MIN_DER_SIGNATURE_LENGTH;

/** The signature of a message in DER, the form the Exchange app reads for a partner or a coin. */
export const signDer = (message: Uint8Array, key: SigningKey): Uint8Array =>
  sign(message, key, "toDERRawBytes", isLongEnoughForDevice);
