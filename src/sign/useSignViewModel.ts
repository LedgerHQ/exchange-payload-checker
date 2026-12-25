import { useMemo } from "react";
import { signProviderInfo, type SignedProviderInfo } from "../core/providerInfo";
import { useProviderInputs, type ProviderInputs } from "../components/useProviderInputs";

export type SignViewModel = {
  inputs: ProviderInputs;
  result: SignedProviderInfo | null;
  pendingReason: string | null;
};

// `exchange-tool sign` always signs in version 2.
const VERSION = 2;

export const useSignViewModel = (): SignViewModel => {
  const { inputs, provider, pendingReason } = useProviderInputs();
  const result = useMemo(
    () =>
      provider
        ? (signProviderInfo(provider.name, provider.publicKey, VERSION).value ?? null)
        : null,
    [provider],
  );

  return { inputs, result, pendingReason };
};
