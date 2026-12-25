import { secp256k1 } from "@noble/curves/secp256k1";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import { describe, expect, it } from "vitest";
import { CLI_K1_PUBLIC_HEX, CLI_R1_PUBLIC_HEX } from "../test/cliSamples";
import { isSignedByLedgerTestKey } from "../test/ledgerSignature";
import { LEDGER_TEST_PUBLIC_KEY } from "./ledgerTestKey";
import { checkProviderName, signProviderInfo } from "./providerInfo";
import type { PublicKey } from "./publicKey";

const K1: PublicKey = { point: hexToBytes(CLI_K1_PUBLIC_HEX), curve: "secp256k1" };
const R1: PublicKey = { point: hexToBytes(CLI_R1_PUBLIC_HEX), curve: "secp256r1" };

describe("the Ledger test key", () => {
  it("has the public key of the exchange-tool CLI", () => {
    // LEDGER_FAKE_PUBLIC_KEY of go/crypto/ledger.go
    expect(bytesToHex(LEDGER_TEST_PUBLIC_KEY)).toBe(
      "0420da62003c0ce097e33644a10fe4c30454069a4454f0fa9d4e84f45091429b5220af9e35c0b2d9289380137307de4dd1d418428cf21a93b33561bb09d88fe579",
    );
  });
});

describe("signProviderInfo", () => {
  it.each([
    // `exchange-tool sign -c k1 -n SELL_TEST` and `-c r1`
    ["version 2 on secp256k1", "SELL_TEST", K1, 2, `0953454c4c5f5445535400${CLI_K1_PUBLIC_HEX}`],
    ["version 2 on secp256r1", "SELL_TEST", R1, 2, `0953454c4c5f5445535401${CLI_R1_PUBLIC_HEX}`],
    // `exchange-tool cal live -c r1 -n SWAP_TEST -v 1`
    ["version 1", "SWAP_TEST", R1, 1, `09535741505f54455354${CLI_R1_PUBLIC_HEX}`],
    // `exchange-tool sign -c k1 -n 'A<b>&"é'`
    ["a name that is not ASCII", 'A<b>&"é', K1, 2, `08413c623e2622c3a900${CLI_K1_PUBLIC_HEX}`],
  ] as const)("signs the message of the CLI for %s", (_name, name, publicKey, version, apdu) => {
    const { value } = signProviderInfo(name, publicKey, version);

    expect(value?.apdu).toBe(apdu);
    expect(isSignedByLedgerTestKey(value!.signature, apdu)).toBe(true);
  });

  it("writes a DER signature the Exchange app accepts, the same each time", () => {
    const signatures = Array.from(
      { length: 40 },
      (_, index) => signProviderInfo(`PROVIDER_${index}`, K1, 2).value!.signature,
    );

    for (const signature of signatures) {
      expect(signature).toMatch(/^30[0-9a-f]+$/);
      expect(signature.length / 2).toBeGreaterThanOrEqual(67);
      expect(signature.length / 2).toBeLessThanOrEqual(73);
    }
    expect(signProviderInfo("PROVIDER_0", K1, 2).value?.signature).toBe(signatures[0]);
  });

  it("warns about a name the Exchange app refuses", () => {
    expect(signProviderInfo("SELL_TEST", K1, 2).value?.warnings).toEqual([]);
    expect(signProviderInfo("AB", K1, 2).value?.warnings).toEqual([
      "The name is 2 bytes: the Exchange app only accepts 3 to 15.",
    ]);
    expect(signProviderInfo("ééééééééé", K1, 2).value?.warnings).toEqual([
      "The name is 18 bytes: the Exchange app only accepts 3 to 15.",
      "The name is not ASCII: Ledger Live sends the name as ASCII, so the Exchange app would not verify this signature.",
    ]);
    expect(signProviderInfo("SELL_TEST ", K1, 2).value?.warnings).toEqual([
      "The name starts or ends with white space: check that it is meant.",
    ]);
  });

  it("writes a DER signature with s in the lower half of the order", () => {
    const order = secp256k1.CURVE.n;
    for (let index = 0; index < 40; index++) {
      const { s } = secp256k1.Signature.fromDER(
        signProviderInfo(`PROVIDER_${index}`, K1, 2).value!.signature,
      );

      expect(s <= order / 2n).toBe(true);
    }
  });

  it("rejects a name whose length does not fit in 1 byte", () => {
    expect(signProviderInfo("a".repeat(255), K1, 2).value?.apdu).toMatch(/^ff61/);
    expect(signProviderInfo("a".repeat(256), K1, 2)).toEqual({
      error: "The name is 256 bytes: its length is written on 1 byte, so the maximum is 255.",
    });
  });
});

describe("checkProviderName", () => {
  it.each([
    ["ABC", { warnings: [] }],
    ["A".repeat(15), { warnings: [] }],
    ["A".repeat(16), { warnings: [expect.stringContaining("16 bytes")] }],
    ["", { warnings: [expect.stringContaining("0 bytes")] }],
    ["ABCé", { warnings: [expect.stringContaining("not ASCII")] }],
    [" ABC", { warnings: [expect.stringContaining("white space")] }],
    ["A".repeat(300), { error: expect.stringContaining("300 bytes"), warnings: [] }],
  ])("checks %j", (name, result) => {
    expect(checkProviderName(name)).toEqual(result);
  });
});
