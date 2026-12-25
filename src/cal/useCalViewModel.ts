import { useMemo, useState } from "react";
import { useProviderInputs, type ProviderInputs } from "../components/useProviderInputs";
import { coinConfig, type CoinConfig } from "../core/coinConfig";
import type { ProviderInfoVersion } from "../core/providerInfo";
import { calProviderInfo, parseCount, type CalProviderInfo } from "./logic";

/** The subcommands of `exchange-tool cal`: "provider" covers `cal cal` and `cal live`. */
export type CalMode = "provider" | "coin";

export type CoinInputs = {
  ticker: string;
  appName: string;
  magnitude: string;
  chainId: string;
  magnitudeError: string | null;
  chainIdError: string | null;
  onTickerChange: (value: string) => void;
  onAppNameChange: (value: string) => void;
  onMagnitudeChange: (value: string) => void;
  onChainIdChange: (value: string) => void;
};

export type CalViewModel = {
  mode: CalMode;
  onModeChange: (value: CalMode) => void;
  provider: {
    inputs: ProviderInputs;
    version: ProviderInfoVersion;
    appName: string;
    result: CalProviderInfo | null;
    pendingReason: string | null;
    onVersionChange: (value: ProviderInfoVersion) => void;
    onAppNameChange: (value: string) => void;
  };
  coin: {
    inputs: CoinInputs;
    result: CoinConfig | null;
    error: string | null;
    pendingReason: string | null;
  };
};

const NOT_A_NUMBER = "Enter a whole decimal number, without a leading 0.";

function useCoin(): CalViewModel["coin"] {
  const [ticker, setTicker] = useState("");
  const [appName, setAppName] = useState("");
  const [magnitude, setMagnitude] = useState("");
  const [chainId, setChainId] = useState("");

  const magnitudeValue = parseCount(magnitude);
  const chainIdValue = parseCount(chainId);
  const isReady =
    ticker !== "" && appName !== "" && magnitudeValue !== null && chainIdValue !== null;
  const config = useMemo(
    () =>
      isReady
        ? coinConfig({ ticker, appName, magnitude: magnitudeValue, chainId: chainIdValue })
        : null,
    [isReady, ticker, appName, magnitudeValue, chainIdValue],
  );

  let pendingReason: string | null = null;
  if (ticker === "" || appName === "") pendingReason = "Enter the ticker and the application.";
  else if (!config?.value) pendingReason = "Fix the fields above.";

  return {
    inputs: {
      ticker,
      appName,
      magnitude,
      chainId,
      magnitudeError: magnitudeValue === null ? NOT_A_NUMBER : null,
      chainIdError: chainIdValue === null ? NOT_A_NUMBER : null,
      onTickerChange: setTicker,
      onAppNameChange: setAppName,
      onMagnitudeChange: setMagnitude,
      onChainIdChange: setChainId,
    },
    result: config?.value ?? null,
    error: config?.error ?? null,
    pendingReason,
  };
}

function useProvider(): CalViewModel["provider"] {
  const { inputs, provider, pendingReason } = useProviderInputs();
  const [version, setVersion] = useState<ProviderInfoVersion>(2);
  const [appName, setAppName] = useState("swap");

  const result = useMemo(
    () => (provider ? (calProviderInfo({ ...provider, version, appName }).value ?? null) : null),
    [provider, version, appName],
  );

  return {
    inputs,
    version,
    appName,
    result,
    pendingReason,
    onVersionChange: setVersion,
    onAppNameChange: setAppName,
  };
}

export const useCalViewModel = (): CalViewModel => {
  const [mode, setMode] = useState<CalMode>("provider");

  return { mode, onModeChange: setMode, provider: useProvider(), coin: useCoin() };
};
