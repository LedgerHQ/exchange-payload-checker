import { useMemo, useState } from "react";
import type { Curve } from "../core/curves";
import { checkProviderName } from "../core/providerInfo";
import { resolvePublicKey, type PublicKey } from "../core/publicKey";

export type ProviderInputs = {
  name: string;
  nameError: string | null;
  curve: Curve;
  publicKey: string;
  publicKeyError: string | null;
  onNameChange: (value: string) => void;
  onCurveChange: (value: Curve) => void;
  onPublicKeyChange: (value: string) => void;
};

/** The state of `ProviderFields`. `provider` is set once the name and the key can be signed. */
export function useProviderInputs(): {
  inputs: ProviderInputs;
  provider: { name: string; publicKey: PublicKey } | null;
  pendingReason: string | null;
} {
  const [name, setName] = useState("");
  const [curve, setCurve] = useState<Curve>("secp256k1");
  const [publicKey, setPublicKey] = useState("");

  const hasKey = publicKey.trim() !== "";
  const resolved = useMemo(
    () => (hasKey ? resolvePublicKey(publicKey, curve) : null),
    [hasKey, publicKey, curve],
  );
  const nameError = checkProviderName(name).error ?? null;
  const publicKeyError = resolved?.error ?? null;

  let pendingReason: string | null = null;
  if (name === "" || !hasKey) pendingReason = "Enter the provider name and its public key.";
  else if (nameError || publicKeyError) pendingReason = "Fix the fields above.";

  const provider = useMemo(
    () => (pendingReason === null && resolved?.value ? { name, publicKey: resolved.value } : null),
    [pendingReason, resolved, name],
  );

  return {
    inputs: {
      name,
      nameError,
      curve,
      publicKey,
      publicKeyError,
      onNameChange: setName,
      onCurveChange: setCurve,
      onPublicKeyChange: setPublicKey,
    },
    provider,
    pendingReason,
  };
}
