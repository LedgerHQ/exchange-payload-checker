import { bytesToHex } from "./bytes";
import {
  CURVE_FLAGS,
  CURVE_IMPLEMENTATIONS,
  SCALAR_BYTES,
  EC_PUBLIC_KEY_OID,
  curveOfOid,
  type Curve,
} from "./curves";
import {
  DER_INTEGER,
  DER_OCTET_STRING,
  DER_OID,
  DER_SEQUENCE,
  derExplicitTag,
  readDerNodes,
  readDerSequence,
  type DerNode,
} from "./der";
import type { Parsed } from "./parsed";
import { pemBlockBytes, readPemBlocks } from "./pem";

/** `curve` is null when the key file does not name its curve. */
export type EcPrivateKey = { scalar: Uint8Array; curve: Curve | null };

const SEC1_LABEL = "EC PRIVATE KEY";
const PKCS8_LABEL = "PRIVATE KEY";

const NOT_A_PRIVATE_KEY = `Paste an EC private key in PEM format: it starts with "-----BEGIN ${SEC1_LABEL}-----".`;
const UNREADABLE = "Could not read an EC private key from this PEM.";

/**
 * `curve` is the hex OID of a named curve, null when the key does not say, or "explicit" when it
 * spells out the curve parameters instead of naming the curve.
 */
type RawKey = { scalar: Uint8Array; curve: string | null };

const EXPLICIT = "explicit";

const curveOfParameters = (node: DerNode | undefined): string | null => {
  if (!node) return null;
  return node.tag === DER_OID ? bytesToHex(node.content) : EXPLICIT;
};

function readSec1(der: Uint8Array): RawKey | null {
  const [version, key, ...optional] = readDerSequence(der) ?? [];
  if (version?.tag !== DER_INTEGER || key?.tag !== DER_OCTET_STRING) return null;
  const parameters = optional.find(node => node.tag === derExplicitTag(0));
  const [curve] = parameters ? (readDerNodes(parameters.content) ?? []) : [];
  return { scalar: key.content, curve: curveOfParameters(curve) };
}

function readPkcs8(der: Uint8Array): RawKey | null {
  const [version, algorithm, key] = readDerSequence(der) ?? [];
  if (
    version?.tag !== DER_INTEGER ||
    algorithm?.tag !== DER_SEQUENCE ||
    key?.tag !== DER_OCTET_STRING
  ) {
    return null;
  }
  const [algorithmOid, curve] = readDerNodes(algorithm.content) ?? [];
  if (algorithmOid?.tag !== DER_OID || bytesToHex(algorithmOid.content) !== EC_PUBLIC_KEY_OID) {
    return null;
  }
  const sec1 = readSec1(key.content);
  return sec1 && { scalar: sec1.scalar, curve: curveOfParameters(curve) ?? sec1.curve };
}

function normalizeScalar(scalar: Uint8Array): Uint8Array | null {
  const firstNonZero = scalar.findIndex(byte => byte !== 0);
  const significant = firstNonZero === -1 ? new Uint8Array() : scalar.subarray(firstNonZero);
  if (significant.length > SCALAR_BYTES) return null;
  const padded = new Uint8Array(SCALAR_BYTES);
  padded.set(significant, SCALAR_BYTES - significant.length);
  return padded;
}

/**
 * Reads an unencrypted EC private key in PEM, SEC1 ("EC PRIVATE KEY", what
 * `openssl ecparam -genkey` writes) or PKCS#8 ("PRIVATE KEY"). Other PEM blocks around it, like
 * "EC PARAMETERS", are skipped.
 */
export function parseEcPrivateKeyPem(pem: string): Parsed<EcPrivateKey> {
  const blocks = readPemBlocks(pem);
  const block = blocks.find(({ label }) => label === SEC1_LABEL || label === PKCS8_LABEL);

  if (!block) {
    if (blocks.some(({ label }) => label === "ENCRYPTED PRIVATE KEY")) {
      return { error: "Encrypted private keys are not supported: decrypt the key first." };
    }
    if (blocks.some(({ label }) => label === "PUBLIC KEY")) {
      return { error: "This is a public key: paste the private key." };
    }
    return { error: NOT_A_PRIVATE_KEY };
  }
  if (block.body.includes("ENCRYPTED")) {
    return { error: "Encrypted private keys are not supported: decrypt the key first." };
  }

  const der = pemBlockBytes(block);
  const raw = der && (block.label === SEC1_LABEL ? readSec1(der) : readPkcs8(der));
  if (!raw) return { error: UNREADABLE };
  // Without a curve name, a key could be signed on the wrong curve without any error.
  if (raw.curve === EXPLICIT) {
    return {
      error:
        "This key spells out its curve parameters instead of naming the curve: convert it with `openssl ec -param_enc named_curve`.",
    };
  }
  const curve = raw.curve === null ? null : curveOfOid(raw.curve);
  if (raw.curve !== null && !curve) {
    return { error: "Unsupported curve: the key must be on secp256k1 or secp256r1." };
  }
  const scalar = normalizeScalar(raw.scalar);
  if (!scalar) return { error: UNREADABLE };
  return { value: { scalar, curve } };
}

export const isValidScalar = (scalar: Uint8Array, curve: Curve): boolean =>
  CURVE_IMPLEMENTATIONS[curve].utils.isValidSecretKey(scalar);

/** The uncompressed public key (0x04 || X || Y), the form registered in CAL. */
export const publicKeyOf = (scalar: Uint8Array, curve: Curve): Uint8Array =>
  CURVE_IMPLEMENTATIONS[curve].getPublicKey(scalar, false);

export type SigningKey = { scalar: Uint8Array; curve: Curve };

export const curveMismatchError = (keyCurve: Curve) =>
  `This key is on ${keyCurve}: switch the curve to ${CURVE_FLAGS[keyCurve]}.`;

/** Reads a PEM private key and checks it against the selected curve, the `-c` flag of the CLI. */
export function resolveSigningKey(pem: string, curve: Curve): Parsed<SigningKey> {
  const parsed = parseEcPrivateKeyPem(pem);
  if (parsed.error !== undefined) return parsed;

  const { scalar, curve: keyCurve } = parsed.value;
  if (keyCurve && keyCurve !== curve) return { error: curveMismatchError(keyCurve) };
  if (!isValidScalar(scalar, curve)) return { error: `This is not a valid ${curve} private key.` };
  return { value: { scalar, curve } };
}
