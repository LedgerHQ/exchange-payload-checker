import { describe, expect, it } from "vitest";
import {
  CLI_K1_PUBLIC_HEX,
  CLI_K1_PUBLIC_PEM,
  CLI_R1_PUBLIC_HEX,
  CLI_R1_PUBLIC_PEM,
} from "../test/cliSamples";
import { TEST_SCALAR, pkcs8PemOn, sec1Pem } from "../test/keys";
import { keyToHex } from "./logic";

describe("keyToHex", () => {
  it.each([
    ["secp256k1", CLI_K1_PUBLIC_PEM, CLI_K1_PUBLIC_HEX],
    ["secp256r1", CLI_R1_PUBLIC_PEM, CLI_R1_PUBLIC_HEX],
  ] as const)("prints the %s sample public key like the CLI", (curve, pem, hex) => {
    expect(keyToHex(pem, curve, "public")).toEqual({ value: hex });
  });

  it("prints a private key as its 32-byte scalar", () => {
    const hex = "07".repeat(32);

    expect(keyToHex(sec1Pem(TEST_SCALAR, "secp256k1"), "secp256k1", "private")).toEqual({
      value: hex,
    });
    expect(keyToHex(pkcs8PemOn(TEST_SCALAR, "secp256r1"), "secp256r1", "private")).toEqual({
      value: hex,
    });
  });

  it("reports a key of the other type or curve", () => {
    expect(keyToHex(CLI_K1_PUBLIC_PEM, "secp256k1", "private").error).toMatch(/public key/);
    expect(keyToHex(sec1Pem(TEST_SCALAR, "secp256k1"), "secp256k1", "public").error).toMatch(
      /private key/,
    );
    expect(keyToHex(CLI_R1_PUBLIC_PEM, "secp256k1", "public").error).toMatch(/switch the curve/);
  });
});
