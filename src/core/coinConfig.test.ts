import { describe, expect, it } from "vitest";
import { isSignedByLedgerTestKey } from "../test/ledgerSignature";
import { coinConfig, type CoinConfigInput } from "./coinConfig";

const coin = (ticker: string, appName: string, magnitude = 0n, chainId = 0n): CoinConfigInput => ({
  ticker,
  appName,
  magnitude,
  chainId,
});

describe("coinConfig", () => {
  it.each([
    ["-t BTC -a Bitcoin", coin("BTC", "Bitcoin"), "0342544307426974636f696e00"],
    ["-t BTC -a Bitcoin -m 8", coin("BTC", "Bitcoin", 8n), "0342544307426974636f696e050342544308"],
    [
      "-t USDT -a Ethereum -m 6 -c 1",
      coin("USDT", "Ethereum", 6n, 1n),
      "045553445408457468657265756d0e0455534454060000000000000001",
    ],
  ])("writes what `exchange-tool cal coin %s` prints", (_flags, input, config) => {
    const { value } = coinConfig(input);

    expect(value?.config).toBe(config);
    expect(isSignedByLedgerTestKey(value!.signature, config)).toBe(true);
  });

  it("writes a chain ID above 16 bits whole, where the CLI cuts it", () => {
    // The CLI writes ...0000000000001170 for `-c 70000`.
    expect(coinConfig(coin("USDT", "Ethereum", 6n, 70000n)).value).toMatchObject({
      config: "045553445408457468657265756d0e0455534454060000000000011170",
      warnings: [
        "The exchange-tool CLI cuts the chain ID to 16 bits and would write 4464. This page writes it whole.",
        "From version 1.24.0, the Ethereum app also needs the fees asset after the chain ID, which this page and the exchange-tool CLI do not write.",
      ],
    });
    expect(coinConfig(coin("USDT", "Ethereum", 6n, 65536n)).value?.warnings[0]).toBe(
      "The exchange-tool CLI cuts the chain ID to 16 bits, which gives 0, so it leaves the chain ID out. This page writes it whole.",
    );
  });

  it.each([
    ["Bitcoin, which has no sub-configuration", coin("BTC", "Bitcoin"), []],
    ["Bitcoin with a magnitude", coin("BTC", "Bitcoin", 8n), []],
    [
      "an EVM coin",
      coin("USDT", "Ethereum", 6n, 1n),
      [
        "From version 1.24.0, the Ethereum app also needs the fees asset after the chain ID, which this page and the exchange-tool CLI do not write.",
      ],
    ],
    [
      "an Ethereum coin without a chain ID",
      coin("ETH", "Ethereum", 18n),
      [
        "The Ethereum app refuses a sub-configuration without a chain ID.",
        "From version 1.24.0, the Ethereum app also needs the fees asset after the chain ID, which this page and the exchange-tool CLI do not write.",
      ],
    ],
    [
      "an Ethereum coin with magnitude 0",
      coin("ETH", "ethereum"),
      ["The Ethereum app refuses a coin without a sub-configuration: enter the magnitude."],
    ],
    [
      "values outside the limits of the Exchange app",
      coin("TOOLONGTICKER", "E"),
      [
        "The ticker is 13 bytes: the Exchange app only accepts 1 to 9.",
        "The application name is 1 bytes: the Exchange app only accepts 3 to 32.",
      ],
    ],
    [
      "a sub-configuration above 64 bytes",
      coin("T".repeat(60), "App", 1n, 1n),
      [
        "The ticker is 60 bytes: the Exchange app only accepts 1 to 9.",
        "The sub-configuration is 70 bytes: the Exchange app only accepts 0 to 64.",
        "From version 1.24.0, the Ethereum app also needs the fees asset after the chain ID, which this page and the exchange-tool CLI do not write.",
      ],
    ],
    [
      "white space around the ticker and the application name",
      coin(" USDT", "Ethereum ", 6n, 1n),
      [
        "The ticker starts or ends with white space: check that it is meant.",
        "The application name starts or ends with white space: check that it is meant.",
        "From version 1.24.0, the Ethereum app also needs the fees asset after the chain ID, which this page and the exchange-tool CLI do not write.",
      ],
    ],
  ])("warns about %s", (_name, input, warnings) => {
    expect(coinConfig(input).value?.warnings).toEqual(warnings);
  });

  it("leaves out the chain ID of a coin with magnitude 0, like the CLI", () => {
    expect(coinConfig(coin("ETH", "Ethereum", 0n, 1n)).value).toMatchObject({
      config: "0345544808457468657265756d00",
      warnings: [
        expect.stringContaining("the chain ID is not written"),
        "The Ethereum app refuses a coin without a sub-configuration: enter the magnitude.",
      ],
    });
  });

  it.each([
    ["a long ticker", coin("T".repeat(256), "App"), "The ticker is 256 bytes"],
    ["a long application name", coin("T", "A".repeat(256)), "The application name is 256 bytes"],
    [
      "a long sub-configuration",
      coin("T".repeat(250), "App", 1n, 1n),
      "The sub-configuration is 260 bytes",
    ],
    ["a magnitude above 1 byte", coin("T", "App", 256n), "it must be 0 to 255."],
    ["a chain ID above uint64", coin("T", "App", 1n, 2n ** 64n), "it must fit in uint64."],
  ])("rejects %s", (_name, input, error) => {
    expect(coinConfig(input).error).toContain(error);
  });

  it("accepts the largest values", () => {
    expect(coinConfig(coin("T", "App", 255n, 2n ** 64n - 1n)).value?.config).toBe(
      "0154034170700b0154ffffffffffffffffff",
    );
  });
});
