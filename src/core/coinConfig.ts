import { bigIntToFixedBytes, bytesToHex, concatBytes, utf8ToBytes } from "./bytes";
import { signWithLedgerTestKey } from "./ledgerTestKey";
import { MAX_PREFIXED_LENGTH, lengthPrefixed } from "./lengthPrefixed";
import type { Parsed } from "./parsed";
import { surroundingSpaceWarnings } from "./textWarnings";

export type CoinConfigInput = {
  ticker: string;
  /** The name of the coin app on the device, case included. */
  appName: string;
  magnitude: bigint;
  /** For EVM chains, which need it. 0 for none. */
  chainId: bigint;
};

export type CoinConfig = {
  /** The serialized configuration in hex: what the CLI prints as "CAL Coin format". */
  config: string;
  /** The DER signature of the configuration in hex, made with the Ledger test key. */
  signature: string;
  warnings: string[];
};

const MAX_MAGNITUDE = 0xffn;
const CHAIN_ID_BYTES = 8;
const MAX_CHAIN_ID = 2n ** BigInt(8 * CHAIN_ID_BYTES) - 1n;
const CLI_MAX_CHAIN_ID = 0xffffn;

// TICKER_MIN_SIZE_B, TICKER_MAX_SIZE_B, APPNAME_MIN_SIZE_B, BOLOS_APPNAME_MAX_SIZE_B and
// MAX_COIN_SUB_CONFIG_SIZE of the Exchange app.
const DEVICE_LIMITS = {
  ticker: { min: 1, max: 9 },
  "application name": { min: 3, max: 32 },
  "sub-configuration": { min: 0, max: 64 },
};

function deviceLimitWarnings(lengths: Record<keyof typeof DEVICE_LIMITS, number>): string[] {
  return Object.entries(DEVICE_LIMITS).flatMap(([name, { min, max }]) => {
    const length = lengths[name as keyof typeof DEVICE_LIMITS];
    return length < min || length > max
      ? [`The ${name} is ${length} bytes: the Exchange app only accepts ${min} to ${max}.`]
      : [];
  });
}

/** app-ethereum `parse_swap_config`: a chain ID and, from version 1.24.0, the fees asset. */
function ethereumWarnings(appName: string, hasSubConfig: boolean, chainId: bigint): string[] {
  if (appName.toLowerCase() !== "ethereum" && chainId === 0n) return [];
  if (!hasSubConfig) {
    return ["The Ethereum app refuses a coin without a sub-configuration: enter the magnitude."];
  }
  return [
    ...(chainId === 0n ? ["The Ethereum app refuses a sub-configuration without a chain ID."] : []),
    "From version 1.24.0, the Ethereum app also needs the fees asset after the chain ID, which this page and the exchange-tool CLI do not write.",
  ];
}

const tooLong = (name: string, length: number) =>
  `The ${name} is ${length} bytes: its length is written on 1 byte, so the maximum is ${MAX_PREFIXED_LENGTH}.`;

/**
 * Builds the configuration of a coin like `exchange-tool cal coin`: ticker, coin app name and, when
 * the magnitude is not 0, a sub-configuration with the ticker, the magnitude and the chain ID.
 */
export function coinConfig({
  ticker,
  appName,
  magnitude,
  chainId,
}: CoinConfigInput): Parsed<CoinConfig> {
  const tickerBytes = utf8ToBytes(ticker);
  const appNameBytes = utf8ToBytes(appName);
  if (tickerBytes.length > MAX_PREFIXED_LENGTH) {
    return { error: tooLong("ticker", tickerBytes.length) };
  }
  if (appNameBytes.length > MAX_PREFIXED_LENGTH) {
    return { error: tooLong("application name", appNameBytes.length) };
  }
  if (magnitude < 0n || magnitude > MAX_MAGNITUDE) {
    return { error: `The magnitude is written on 1 byte: it must be 0 to ${MAX_MAGNITUDE}.` };
  }
  if (chainId < 0n || chainId > MAX_CHAIN_ID) {
    return { error: `The chain ID is written on ${CHAIN_ID_BYTES} bytes: it must fit in uint64.` };
  }

  // Like the CLI, a coin with magnitude 0 has no sub-configuration, whatever its chain ID.
  const hasSubConfig = magnitude !== 0n;
  const subConfig = hasSubConfig
    ? concatBytes(
        lengthPrefixed(tickerBytes),
        Uint8Array.of(Number(magnitude)),
        chainId === 0n ? new Uint8Array() : bigIntToFixedBytes(chainId, CHAIN_ID_BYTES),
      )
    : new Uint8Array();
  if (subConfig.length > MAX_PREFIXED_LENGTH) {
    return { error: tooLong("sub-configuration", subConfig.length) };
  }

  const warnings = [
    ...deviceLimitWarnings({
      ticker: tickerBytes.length,
      "application name": appNameBytes.length,
      "sub-configuration": subConfig.length,
    }),
    ...surroundingSpaceWarnings("ticker", ticker),
    ...surroundingSpaceWarnings("application name", appName),
  ];
  if (!hasSubConfig && chainId !== 0n) {
    warnings.push(
      "With magnitude 0 there is no sub-configuration, like in the exchange-tool CLI, so the chain ID is not written.",
    );
  }
  if (hasSubConfig && chainId > CLI_MAX_CHAIN_ID) {
    const cut = chainId & CLI_MAX_CHAIN_ID;
    warnings.push(
      cut === 0n
        ? "The exchange-tool CLI cuts the chain ID to 16 bits, which gives 0, so it leaves the chain ID out. This page writes it whole."
        : `The exchange-tool CLI cuts the chain ID to 16 bits and would write ${cut}. This page writes it whole.`,
    );
  }
  warnings.push(...ethereumWarnings(appName, hasSubConfig, chainId));

  const config = concatBytes(
    lengthPrefixed(tickerBytes),
    lengthPrefixed(appNameBytes),
    lengthPrefixed(subConfig),
  );
  return {
    value: {
      config: bytesToHex(config),
      signature: bytesToHex(signWithLedgerTestKey(config)),
      warnings,
    },
  };
}
