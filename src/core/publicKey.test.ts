import { describe, expect, it } from "vitest";
import { bytesToHex } from "./bytes";
import { CURVE_IMPLEMENTATIONS } from "./curves";
import { publicKeyOf } from "./privateKey";
import { parseEcPublicKeyPem, resolvePublicKey, resolvePublicKeyPem } from "./publicKey";
import {
  CLI_K1_PUBLIC_HEX as CLI_K1_HEX,
  CLI_K1_PUBLIC_PEM as CLI_K1_PEM,
  CLI_R1_PUBLIC_HEX as CLI_R1_HEX,
  CLI_R1_PUBLIC_PEM as CLI_R1_PEM,
} from "../test/cliSamples";
import { TEST_SCALAR, sec1Pem, spkiPem, spkiPemOn, toPem } from "../test/keys";

const K1_POINT = publicKeyOf(TEST_SCALAR, "secp256k1");
const K1_COMPRESSED = CURVE_IMPLEMENTATIONS.secp256k1.getPublicKey(TEST_SCALAR, true);

describe("parseEcPublicKeyPem", () => {
  it.each([
    ["secp256k1", CLI_K1_PEM, CLI_K1_HEX],
    ["secp256r1", CLI_R1_PEM, CLI_R1_HEX],
  ] as const)("reads the %s sample key of the CLI", (curve, pem, hex) => {
    const parsed = parseEcPublicKeyPem(pem);

    expect(parsed.value?.curve).toBe(curve);
    expect(bytesToHex(parsed.value!.point)).toBe(hex);
  });

  it("uncompresses a compressed key", () => {
    expect(parseEcPublicKeyPem(spkiPemOn(K1_COMPRESSED, "secp256k1")).value?.point).toEqual(
      K1_POINT,
    );
  });

  it.each([
    ["a private key", sec1Pem(TEST_SCALAR, "secp256k1"), /private key/],
    ["text that is not PEM", "hello", /Paste an EC public key/],
    ["a point that is not on the curve", spkiPemOn(K1_POINT, "secp256r1"), /Could not read/],
    ["a truncated key", toPem("PUBLIC KEY", Uint8Array.of(0x30, 0x10, 0x30)), /Could not read/],
    // secp384r1, 1.3.132.0.34
    ["a key on another curve", spkiPem(K1_POINT, "2b81040022"), /Unsupported curve/],
    // rsaEncryption, 1.2.840.113549.1.1.1
    [
      "a key that is not EC",
      spkiPem(K1_POINT, "2b8104000a", "2a864886f70d010101"),
      /Could not read/,
    ],
  ])("rejects %s", (_name, pem, error) => {
    expect(parseEcPublicKeyPem(pem).error).toMatch(error);
  });
});

describe("resolvePublicKeyPem", () => {
  it("rejects a key on the other curve", () => {
    expect(resolvePublicKeyPem(CLI_R1_PEM, "secp256k1").error).toBe(
      "This key is on secp256r1: switch the curve to r1.",
    );
  });
});

describe("resolvePublicKey", () => {
  it("reads PEM", () => {
    expect(bytesToHex(resolvePublicKey(CLI_K1_PEM, "secp256k1").value!.point)).toBe(CLI_K1_HEX);
  });

  it.each([
    ["uncompressed hex", CLI_K1_HEX],
    ["hex with a 0x prefix and spaces", ` 0x${CLI_K1_HEX.slice(0, 20)} ${CLI_K1_HEX.slice(20)}\n`],
  ])("reads %s", (_name, input) => {
    expect(resolvePublicKey(input, "secp256k1")).toEqual({
      value: { curve: "secp256k1", point: expect.any(Uint8Array) },
    });
    expect(bytesToHex(resolvePublicKey(input, "secp256k1").value!.point)).toBe(CLI_K1_HEX);
  });

  it.each([
    ["the compressed key", `03${CLI_K1_HEX.slice(2, 66)}`],
    ["the compressed secp256r1 key, also a valid secp256k1 point", `02${CLI_R1_HEX.slice(2, 66)}`],
  ])("refuses %s in hex, which does not say its curve", (_name, input) => {
    expect(resolvePublicKey(input, "secp256k1").error).toBe(
      "A compressed key in hex does not say its curve: paste the 65-byte key that starts with 04, or the PEM.",
    );
  });

  it.each(["hello", "04abcd", CLI_R1_HEX])("rejects %j as a secp256k1 key", input => {
    expect(resolvePublicKey(input, "secp256k1").error).toBe(
      "This is not a secp256k1 public key in PEM or hex.",
    );
  });
});
