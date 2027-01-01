import { bytesToHex } from "../core/bytes";
import type { Curve } from "../core/curves";
import type { Parsed } from "../core/parsed";
import { resolveSigningKey } from "../core/privateKey";
import { resolvePublicKeyPem } from "../core/publicKey";

/** The `-t` flag of `exchange-tool hex`. */
export type KeyType = "private" | "public";

/** The "Hex value" of `exchange-tool hex`: the 32-byte scalar or the uncompressed public point. */
export function keyToHex(pem: string, curve: Curve, keyType: KeyType): Parsed<string> {
  if (keyType === "private") {
    const key = resolveSigningKey(pem, curve);
    return key.value ? { value: bytesToHex(key.value.scalar) } : { error: key.error };
  }
  const key = resolvePublicKeyPem(pem, curve);
  return key.value ? { value: bytesToHex(key.value.point) } : { error: key.error };
}
