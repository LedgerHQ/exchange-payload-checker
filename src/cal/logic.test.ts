import { hexToBytes } from "@noble/hashes/utils";
import { describe, expect, it } from "vitest";
import type { PublicKey } from "../core/publicKey";
import { CLI_K1_PUBLIC_HEX, CLI_R1_PUBLIC_HEX } from "../test/cliSamples";
import { isSignedByLedgerTestKey } from "../test/ledgerSignature";
import { calProviderInfo, parseCount } from "./logic";

const K1: PublicKey = { point: hexToBytes(CLI_K1_PUBLIC_HEX), curve: "secp256k1" };
const R1: PublicKey = { point: hexToBytes(CLI_R1_PUBLIC_HEX), curve: "secp256r1" };

describe("calProviderInfo", () => {
  it("writes the Ledger Live format of the CLI", () => {
    // `exchange-tool cal live -c r1 -n SWAP_TEST -v 1 -a sell`
    const { value } = calProviderInfo({
      name: "SWAP_TEST",
      publicKey: R1,
      version: 1,
      appName: "sell",
    });

    expect(value?.apdu).toBe(`09535741505f54455354${CLI_R1_PUBLIC_HEX}`);
    expect(value?.live).toBe(
      `{"name":"SWAP_TEST","payloadSignatureComputedFormat":"jws","publicKey":{"curve":"secp256r1","data":"${CLI_R1_PUBLIC_HEX}"},"service":{"appVersion":1,"name":"sell"},"signature":"${value?.signature}"}`,
    );
    expect(isSignedByLedgerTestKey(value!.signature, value!.apdu)).toBe(true);
  });

  it("writes the CAL format of the CLI, without the signature", () => {
    // `exchange-tool cal cal -c k1 -n SWAP_TEST -v 2`
    const { value } = calProviderInfo({
      name: "SWAP_TEST",
      publicKey: K1,
      version: 2,
      appName: "swap",
    });

    expect(value?.cal).toBe(
      [
        "{",
        '\t"name": "SWAP_TEST",',
        '\t"payloadSignatureComputedFormat": "jws",',
        '\t"publicKey": {',
        '\t\t"curve": "secp256k1",',
        `\t\t"data": "${CLI_K1_PUBLIC_HEX}"`,
        "\t},",
        '\t"service": {',
        '\t\t"appVersion": 2,',
        '\t\t"name": "swap"',
        "\t}",
        "}",
      ].join("\n"),
    );
  });

  it("escapes text like Go", () => {
    // `exchange-tool cal live -c k1 -n 'A<b>&"é' -a sell`
    const { value } = calProviderInfo({
      name: 'A<b>&"é',
      publicKey: K1,
      version: 2,
      appName: "sell",
    });

    expect(value?.live).toContain(String.raw`{"name":"A\u003cb\u003e\u0026\"é",`);
    expect(value?.cal).toContain(String.raw`"name": "A\u003cb\u003e\u0026\"é",`);
  });

  it.each([
    [
      "swap",
      R1,
      "In version 1, the Exchange app reads a swap key on secp256k1 only: this key is on secp256r1. Use version 2.",
    ],
    [
      "sell",
      K1,
      "In version 1, the Exchange app reads a sell key on secp256r1 only: this key is on secp256k1. Use version 2.",
    ],
    [
      "fund",
      K1,
      "In version 1, the Exchange app reads a fund key on secp256r1 only: this key is on secp256k1. Use version 2.",
    ],
  ] as const)(
    "warns about a %s key on the wrong curve in version 1",
    (appName, publicKey, warning) => {
      const input = { name: "SWAP_TEST", publicKey, appName };

      expect(calProviderInfo({ ...input, version: 1 }).value?.warnings).toEqual([warning]);
      expect(calProviderInfo({ ...input, version: 2 }).value?.warnings).toEqual([]);
    },
  );

  it("warns about white space around the application name", () => {
    expect(
      calProviderInfo({ name: "SWAP_TEST", publicKey: K1, version: 2, appName: "swap " }).value
        ?.warnings,
    ).toEqual(["The application name starts or ends with white space: check that it is meant."]);
  });

  it("rejects a name that cannot be signed", () => {
    expect(
      calProviderInfo({ name: "a".repeat(256), publicKey: K1, version: 2, appName: "swap" }).error,
    ).toContain("256 bytes");
  });
});

describe("parseCount", () => {
  it.each([
    ["", 0n],
    [" 6 ", 6n],
    ["18446744073709551616", 18446744073709551616n],
    ["-1", null],
    ["1.5", null],
    ["0x10", null],
    ["0", 0n],
    ["010", null],
    ["00", null],
    ["six", null],
  ])("reads %j", (text, value) => {
    expect(parseCount(text)).toBe(value);
  });
});
