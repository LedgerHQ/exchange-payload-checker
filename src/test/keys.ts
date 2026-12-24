import { concatBytes, hexToBytes } from "@noble/hashes/utils";
import type { Curve } from "../core/curves";

export const TEST_SCALAR = new Uint8Array(32).fill(7);

const CURVE_OIDS: Record<Curve, string> = {
  secp256k1: "2b8104000a",
  secp256r1: "2a8648ce3d030107",
};
const EC_PUBLIC_KEY_OID = "2a8648ce3d0201";

const INTEGER = 0x02;
const BIT_STRING = 0x03;
const OCTET_STRING = 0x04;
const OID = 0x06;
const SEQUENCE = 0x30;
const EXPLICIT_0 = 0xa0;

// Short-form lengths only: every structure here is under 128 bytes.
const der = (tag: number, ...parts: Uint8Array[]) => {
  const content = concatBytes(...parts);
  return concatBytes(Uint8Array.of(tag, content.length), content);
};

const oid = (hex: string) => der(OID, hexToBytes(hex));

/**
 * A PEM block with the given text inside, to test what the parser does with a broken block. Built
 * at run time so that secret scanners do not take these fixtures for real keys.
 */
export const pemBlock = (label: string, body: string) => {
  const dashes = "-".repeat(5);
  return `${dashes}BEGIN ${label}${dashes}\n${body}\n${dashes}END ${label}${dashes}`;
};

export const toPem = (label: string, bytes: Uint8Array) =>
  [
    `-----BEGIN ${label}-----`,
    ...(Buffer.from(bytes)
      .toString("base64")
      .match(/.{1,64}/g) ?? []),
    `-----END ${label}-----`,
    "",
  ].join("\n");

/** SEC1 `ECPrivateKey`. `curve: null` leaves out the optional curve parameters. */
export const sec1Der = (scalar: Uint8Array, curve: Curve | null) =>
  der(
    SEQUENCE,
    der(INTEGER, Uint8Array.of(1)),
    der(OCTET_STRING, scalar),
    ...(curve ? [der(EXPLICIT_0, oid(CURVE_OIDS[curve]))] : []),
  );

export const sec1Pem = (scalar: Uint8Array, curve: Curve | null) =>
  toPem("EC PRIVATE KEY", sec1Der(scalar, curve));

/** Stands for explicit `ECParameters`: a SEQUENCE where a named curve has its OID. */
const EXPLICIT_PARAMETERS = der(SEQUENCE, der(INTEGER, Uint8Array.of(1)));

/** SEC1 and PKCS#8 keys that spell out their curve parameters instead of naming the curve. */
export const explicitCurvePems = (scalar: Uint8Array) => ({
  sec1: toPem(
    "EC PRIVATE KEY",
    der(
      SEQUENCE,
      der(INTEGER, Uint8Array.of(1)),
      der(OCTET_STRING, scalar),
      der(EXPLICIT_0, EXPLICIT_PARAMETERS),
    ),
  ),
  pkcs8: toPem(
    "PRIVATE KEY",
    der(
      SEQUENCE,
      der(INTEGER, Uint8Array.of(0)),
      der(SEQUENCE, oid(EC_PUBLIC_KEY_OID), EXPLICIT_PARAMETERS),
      der(OCTET_STRING, sec1Der(scalar, null)),
    ),
  ),
});

export const pkcs8Pem = (
  scalar: Uint8Array,
  curveOidHex: string,
  algorithmOidHex = EC_PUBLIC_KEY_OID,
) =>
  toPem(
    "PRIVATE KEY",
    der(
      SEQUENCE,
      der(INTEGER, Uint8Array.of(0)),
      der(SEQUENCE, oid(algorithmOidHex), oid(curveOidHex)),
      der(OCTET_STRING, sec1Der(scalar, null)),
    ),
  );

export const pkcs8PemOn = (scalar: Uint8Array, curve: Curve) => pkcs8Pem(scalar, CURVE_OIDS[curve]);

/** `SubjectPublicKeyInfo` of a public point, compressed or not. */
export const spkiPem = (
  point: Uint8Array,
  curveOidHex: string,
  algorithmOidHex = EC_PUBLIC_KEY_OID,
) =>
  toPem(
    "PUBLIC KEY",
    der(
      SEQUENCE,
      der(SEQUENCE, oid(algorithmOidHex), oid(curveOidHex)),
      der(BIT_STRING, Uint8Array.of(0), point),
    ),
  );

export const spkiPemOn = (point: Uint8Array, curve: Curve) => spkiPem(point, CURVE_OIDS[curve]);
