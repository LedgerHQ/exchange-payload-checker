import { bytesToHex, parseHex } from "./bytes";
import { CURVE_IMPLEMENTATIONS, EC_PUBLIC_KEY_OID, curveOfOid, type Curve } from "./curves";
import { DER_BIT_STRING, DER_OID, DER_SEQUENCE, readDerNodes, readDerSequence } from "./der";
import type { Parsed } from "./parsed";
import { looksLikePem, pemBlockBytes, readPemBlocks } from "./pem";
import { curveMismatchError } from "./privateKey";

/** `point` is uncompressed (0x04 || X || Y), the form the Exchange app and CAL expect. */
export type PublicKey = { point: Uint8Array; curve: Curve };

const NOT_A_PUBLIC_KEY =
  'Paste an EC public key in PEM format: it starts with "-----BEGIN PUBLIC KEY-----".';
const UNREADABLE = "Could not read an EC public key from this PEM.";

/** The point as uncompressed bytes, or null when it is not on the curve. */
function uncompressedPoint(bytes: Uint8Array, curve: Curve): Uint8Array | null {
  try {
    return CURVE_IMPLEMENTATIONS[curve].Point.fromBytes(bytes).toBytes(false);
  } catch {
    return null;
  }
}

/** Reads a `SubjectPublicKeyInfo` ("PUBLIC KEY", what `openssl ec -pubout` writes). */
export function parseEcPublicKeyPem(pem: string): Parsed<PublicKey> {
  const blocks = readPemBlocks(pem);
  const block = blocks.find(({ label }) => label === "PUBLIC KEY");
  if (!block) {
    return {
      error: blocks.some(({ label }) => label.endsWith("PRIVATE KEY"))
        ? "This is a private key: paste the public key."
        : NOT_A_PUBLIC_KEY,
    };
  }

  const der = pemBlockBytes(block);
  const [algorithm, key] = (der && readDerSequence(der)) ?? [];
  if (algorithm?.tag !== DER_SEQUENCE || key?.tag !== DER_BIT_STRING) return { error: UNREADABLE };
  const [algorithmOid, curveOid] = readDerNodes(algorithm.content) ?? [];
  if (
    algorithmOid?.tag !== DER_OID ||
    bytesToHex(algorithmOid.content) !== EC_PUBLIC_KEY_OID ||
    curveOid?.tag !== DER_OID
  ) {
    return { error: UNREADABLE };
  }

  const curve = curveOfOid(bytesToHex(curveOid.content));
  if (!curve) return { error: "Unsupported curve: the key must be on secp256k1 or secp256r1." };
  // A BIT STRING starts with its count of unused bits, 0 for a key.
  const point = uncompressedPoint(key.content.subarray(1), curve);
  return point ? { value: { point, curve } } : { error: UNREADABLE };
}

const COMPRESSED_HEX =
  "A compressed key in hex does not say its curve: paste the 65-byte key that starts with 04, or the PEM.";

function parsePublicKeyHex(input: string, curve: Curve): Parsed<PublicKey> {
  const bytes = parseHex(input.replace(/\s+/g, "").replace(/^0x/i, ""));
  // Most compressed points are also valid on the other curve, as another key.
  if (bytes?.length === 33) return { error: COMPRESSED_HEX };
  const point = bytes && uncompressedPoint(bytes, curve);
  return point
    ? { value: { point, curve } }
    : { error: `This is not a ${curve} public key in PEM or hex.` };
}

/** Reads a PEM public key and checks it against the selected curve, the `-c` flag of the CLI. */
export function resolvePublicKeyPem(pem: string, curve: Curve): Parsed<PublicKey> {
  const parsed = parseEcPublicKeyPem(pem);
  if (parsed.value && parsed.value.curve !== curve) {
    return { error: curveMismatchError(parsed.value.curve) };
  }
  return parsed;
}

/** `resolvePublicKeyPem` that also accepts the 65-byte uncompressed key in hex. */
export const resolvePublicKey = (input: string, curve: Curve): Parsed<PublicKey> =>
  looksLikePem(input) ? resolvePublicKeyPem(input, curve) : parsePublicKeyHex(input, curve);
