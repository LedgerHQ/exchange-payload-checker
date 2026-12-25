import { bytesToHex } from "../core/bytes";
import { toGoJson } from "../core/goJson";
import type { Parsed } from "../core/parsed";
import { signProviderInfo, type ProviderInfoVersion } from "../core/providerInfo";
import type { Curve } from "../core/curves";
import type { PublicKey } from "../core/publicKey";
import { surroundingSpaceWarnings } from "../core/textWarnings";

export type CalProviderInput = {
  name: string;
  publicKey: PublicKey;
  version: ProviderInfoVersion;
  /** The service the key is for: the `-a` flag of the CLI, "swap" by default. */
  appName: string;
};

export type CalProviderInfo = {
  /** What `exchange-tool cal live` prints, with its own signature. */
  live: string;
  /** What `exchange-tool cal cal` prints. */
  cal: string;
  apdu: string;
  signature: string;
  warnings: string[];
};

/** In version 1, the Exchange app reads the partner key on the curve of the service. */
const VERSION_1_CURVES: Record<string, Curve> = {
  swap: "secp256k1",
  sell: "secp256r1",
  fund: "secp256r1",
};

function versionWarnings({ publicKey, version, appName }: CalProviderInput): string[] {
  const curve = VERSION_1_CURVES[appName];
  return version === 1 && curve && curve !== publicKey.curve
    ? [
        `In version 1, the Exchange app reads a ${appName} key on ${curve} only: this key is on ${publicKey.curve}. Use version 2.`,
      ]
    : [];
}

/** The provider entry in the two formats of `exchange-tool cal`. */
export function calProviderInfo(input: CalProviderInput): Parsed<CalProviderInfo> {
  const { name, publicKey, version, appName } = input;
  const signed = signProviderInfo(name, publicKey, version);
  if (!signed.value) return { error: signed.error };

  const entry = {
    name,
    payloadSignatureComputedFormat: "jws",
    publicKey: { curve: publicKey.curve, data: bytesToHex(publicKey.point) },
    service: { appVersion: version, name: appName },
  };
  return {
    value: {
      live: toGoJson(JSON.stringify({ ...entry, signature: signed.value.signature })),
      cal: toGoJson(JSON.stringify(entry, null, "\t")),
      ...signed.value,
      warnings: [
        ...signed.value.warnings,
        ...versionWarnings(input),
        ...surroundingSpaceWarnings("application name", appName),
      ],
    },
  };
}

/**
 * A whole decimal number typed in a field, 0 when the field is empty like the default of the CLI
 * flag. A leading 0 is refused: the CLI reads "010" as octal, 8.
 */
export function parseCount(text: string): bigint | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0n;
  return /^(0|[1-9]\d*)$/.test(trimmed) ? BigInt(trimmed) : null;
}
