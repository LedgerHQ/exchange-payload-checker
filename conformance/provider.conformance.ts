import { createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { calProviderInfo } from "../src/cal/logic";
import { coinConfig } from "../src/core/coinConfig";
import type { Curve } from "../src/core/curves";
import { LEDGER_TEST_PUBLIC_KEY } from "../src/core/ledgerTestKey";
import { signProviderInfo, type ProviderInfoVersion } from "../src/core/providerInfo";
import { resolvePublicKeyPem } from "../src/core/publicKey";
import { spkiPemOn } from "../src/test/keys";
import { isSignedByLedgerTestKey } from "../src/test/ledgerSignature";
import {
  cliCalCal,
  cliCalCoin,
  cliCalLive,
  cliSign,
  publicKeyPath,
  type CliCalProvider,
} from "./cli";
import { TEXT_ALPHABET, randomSource } from "./random";

const CURVES: Curve[] = ["secp256k1", "secp256r1"];
const publicKeyOn = (curve: Curve) =>
  resolvePublicKeyPem(readFileSync(publicKeyPath(curve), "utf8"), curve).value!;

// A check of the signatures of this page that does not go through the library that made them.
const ledgerTestKey = createPublicKey(spkiPemOn(LEDGER_TEST_PUBLIC_KEY, "secp256k1"));
const nodeVerifies = (signature: string, message: string) =>
  verify("sha256", Buffer.from(message, "hex"), ledgerTestKey, Buffer.from(signature, "hex"));

// A command line argument cannot hold a NUL, and Go's JSON encoder has its own escapes.
const ALPHABET = [...TEXT_ALPHABET, "\b", "\f", "\r", "\u0001", "\u007f", "\u2028", "\u2029"];

function randomProviders(count: number): CliCalProvider[] {
  const random = randomSource(count);
  return [
    { curve: "secp256k1", name: "SWAP_TEST", version: 2, appName: "swap" },
    { curve: "secp256r1", name: "SELL_TEST", version: 1, appName: "sell" },
    { curve: "secp256k1", name: "-n", version: 2, appName: "--fund" },
    { curve: "secp256r1", name: "a".repeat(255), version: 2, appName: "" },
    ...Array.from({ length: count }, () => ({
      curve: CURVES[random.below(2)]!,
      // An empty name is a field left empty on the page.
      name: random.text(ALPHABET) || "x",
      version: 1 + random.below(2),
      appName: random.text(ALPHABET),
    })),
  ];
}

const PROVIDERS = randomProviders(60);

describe("sign", () => {
  it("signs the message of the CLI, and each signature verifies with the Ledger test key", () => {
    const mismatches: unknown[] = [];

    for (const provider of PROVIDERS) {
      const cli = cliSign(provider);
      const web = signProviderInfo(provider.name, publicKeyOn(provider.curve), 2).value;
      const agrees =
        web?.apdu === cli.apdu &&
        isSignedByLedgerTestKey(cli.signature, cli.apdu) &&
        nodeVerifies(web.signature, web.apdu);
      if (!agrees) mismatches.push({ provider, cli, web });
    }

    expect(mismatches).toEqual([]);
  });
});

describe("cal", () => {
  it("writes the Ledger Live and CAL formats of the CLI", () => {
    const mismatches: unknown[] = [];

    for (const provider of PROVIDERS) {
      const live = cliCalLive(provider);
      const web = calProviderInfo({
        name: provider.name,
        publicKey: publicKeyOn(provider.curve),
        version: provider.version as ProviderInfoVersion,
        appName: provider.appName,
      }).value;
      // The CLI signs with a random nonce, so only the signature may differ.
      const cliSignature = (JSON.parse(live.json) as { signature: string }).signature;
      const agrees =
        web?.apdu === live.apdu &&
        web.live === live.json.replace(cliSignature, web.signature) &&
        web.cal === cliCalCal(provider) &&
        isSignedByLedgerTestKey(cliSignature, live.apdu) &&
        nodeVerifies(web.signature, web.apdu);
      if (!agrees) mismatches.push({ provider, live, web });
    }

    expect(mismatches).toEqual([]);
  });

  it("writes the coin configuration of the CLI", () => {
    const random = randomSource(7);
    const coins = [
      { ticker: "BTC", appName: "Bitcoin", magnitude: 0, chainId: 0 },
      { ticker: "ETH", appName: "Ethereum", magnitude: 0, chainId: 1 },
      { ticker: "USDT", appName: "Ethereum", magnitude: 6, chainId: 1 },
      { ticker: "T".repeat(245), appName: "A".repeat(255), magnitude: 255, chainId: 65535 },
      ...Array.from({ length: 60 }, () => ({
        ticker: random.text(ALPHABET) || "x",
        appName: random.text(ALPHABET) || "x",
        magnitude: random.below(3) === 0 ? 0 : random.below(256),
        // The CLI cuts a chain ID above 16 bits.
        chainId: random.below(3) === 0 ? 0 : random.below(65536),
      })),
    ];
    const mismatches: unknown[] = [];

    for (const coin of coins) {
      const cli = cliCalCoin(coin);
      const web = coinConfig({
        ...coin,
        magnitude: BigInt(coin.magnitude),
        chainId: BigInt(coin.chainId),
      }).value;
      if (web?.config !== cli || !nodeVerifies(web.signature, web.config)) {
        mismatches.push({ coin, cli, web });
      }
    }

    expect(mismatches).toEqual([]);
  });
});
