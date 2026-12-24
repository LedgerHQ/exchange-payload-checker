import { p256 } from "@noble/curves/nist";
import { secp256k1 } from "@noble/curves/secp256k1";

export type Curve = "secp256k1" | "secp256r1";

/** The `-c` flag of the exchange-tool CLI. */
export const CURVE_FLAGS: Record<Curve, string> = { secp256k1: "k1", secp256r1: "r1" };

export const CURVE_IMPLEMENTATIONS = { secp256k1, secp256r1: p256 };

/** Hex of the DER content of each named curve OID: 1.3.132.0.10 and 1.2.840.10045.3.1.7. */
const CURVES_BY_OID = new Map<string, Curve>([
  ["2b8104000a", "secp256k1"],
  ["2a8648ce3d030107", "secp256r1"],
]);

export const curveOfOid = (oidHex: string): Curve | null => CURVES_BY_OID.get(oidHex) ?? null;

/** id-ecPublicKey, 1.2.840.10045.2.1 */
export const EC_PUBLIC_KEY_OID = "2a8648ce3d0201";

export const SCALAR_BYTES = 32;
