import { describe, expect, it } from "vitest";
import { TEST_SCALAR, explicitCurvePems, pkcs8Pem, pkcs8PemOn, sec1Pem, toPem } from "../test/keys";
import { isValidScalar, parseEcPrivateKeyPem, publicKeyOf, resolveSigningKey } from "./privateKey";

describe("parseEcPrivateKeyPem", () => {
  it.each(["secp256k1", "secp256r1"] as const)("reads a SEC1 %s key", curve => {
    expect(parseEcPrivateKeyPem(sec1Pem(TEST_SCALAR, curve))).toEqual({
      value: { scalar: TEST_SCALAR, curve },
    });
  });

  it.each(["secp256k1", "secp256r1"] as const)("reads a PKCS#8 %s key", curve => {
    expect(parseEcPrivateKeyPem(pkcs8PemOn(TEST_SCALAR, curve))).toEqual({
      value: { scalar: TEST_SCALAR, curve },
    });
  });

  it("reads a key that does not name its curve", () => {
    expect(parseEcPrivateKeyPem(sec1Pem(TEST_SCALAR, null)).value?.curve).toBeNull();
  });

  it("skips the EC PARAMETERS block that openssl writes before the key", () => {
    const pem = `${toPem("EC PARAMETERS", Uint8Array.of(6, 5, 0x2b, 0x81, 4, 0, 10))}${sec1Pem(TEST_SCALAR, "secp256k1")}`;

    expect(parseEcPrivateKeyPem(pem).value?.curve).toBe("secp256k1");
  });

  it("pads a short scalar and drops a leading zero byte", () => {
    const short = Uint8Array.of(1, 2, 3);
    const padded = new Uint8Array(32);
    padded.set(short, 29);

    expect(parseEcPrivateKeyPem(sec1Pem(short, "secp256k1")).value?.scalar).toEqual(padded);
    expect(
      parseEcPrivateKeyPem(sec1Pem(Uint8Array.of(0, ...TEST_SCALAR), "secp256k1")).value?.scalar,
    ).toEqual(TEST_SCALAR);
  });

  it("rejects a scalar longer than 32 bytes", () => {
    const pem = sec1Pem(new Uint8Array(33).fill(1), "secp256k1");

    expect(parseEcPrivateKeyPem(pem).error).toMatch(/Could not read/);
  });

  it("rejects a key on another curve, also when its scalar is longer than 32 bytes", () => {
    // secp384r1, 1.3.132.0.34
    expect(parseEcPrivateKeyPem(pkcs8Pem(TEST_SCALAR, "2b81040022")).error).toMatch(
      /Unsupported curve/,
    );
    expect(parseEcPrivateKeyPem(pkcs8Pem(new Uint8Array(48).fill(7), "2b81040022")).error).toMatch(
      /Unsupported curve/,
    );
  });

  it.each(Object.entries(explicitCurvePems(TEST_SCALAR)))(
    "rejects a %s key with explicit curve parameters, which could be signed on the wrong curve",
    (_format, pem) => {
      expect(parseEcPrivateKeyPem(pem).error).toMatch(/spells out its curve parameters/);
      expect(resolveSigningKey(pem, "secp256k1").error).toMatch(/spells out/);
    },
  );

  it("rejects a public key", () => {
    expect(parseEcPrivateKeyPem(toPem("PUBLIC KEY", Uint8Array.of(0x30, 0))).error).toMatch(
      /public key/,
    );
  });

  it("rejects an encrypted key", () => {
    const traditional = `-----BEGIN EC PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-256-CBC,00\n\nAAAA\n-----END EC PRIVATE KEY-----`;

    expect(parseEcPrivateKeyPem(traditional).error).toMatch(/Encrypted/);
    expect(
      parseEcPrivateKeyPem(toPem("ENCRYPTED PRIVATE KEY", Uint8Array.of(0x30, 0))).error,
    ).toMatch(/Encrypted/);
  });

  it.each([
    ["text that is not PEM", "hello", /Paste an EC private key/],
    ["a hex key", "07".repeat(32), /Paste an EC private key/],
    [
      "invalid base64",
      "-----BEGIN EC PRIVATE KEY-----\n!!!\n-----END EC PRIVATE KEY-----",
      /Could not read/,
    ],
    [
      "truncated DER",
      toPem("EC PRIVATE KEY", Uint8Array.of(0x30, 0x40, 2, 1, 1)),
      /Could not read/,
    ],
    // rsaEncryption, 1.2.840.113549.1.1.1
    [
      "a key that is not EC",
      pkcs8Pem(TEST_SCALAR, "2b8104000a", "2a864886f70d010101"),
      /Could not read/,
    ],
  ])("rejects %s", (_name, pem, error) => {
    expect(parseEcPrivateKeyPem(pem).error).toMatch(error);
  });
});

describe("isValidScalar", () => {
  it("rejects 0 and accepts a scalar below the curve order", () => {
    expect(isValidScalar(new Uint8Array(32), "secp256k1")).toBe(false);
    expect(isValidScalar(new Uint8Array(32).fill(0xff), "secp256r1")).toBe(false);
    expect(isValidScalar(TEST_SCALAR, "secp256r1")).toBe(true);
  });
});

describe("publicKeyOf", () => {
  it("returns the uncompressed public key", () => {
    const publicKey = publicKeyOf(TEST_SCALAR, "secp256k1");

    expect(publicKey).toHaveLength(65);
    expect(publicKey[0]).toBe(4);
  });
});

describe("resolveSigningKey", () => {
  it("returns the key on the selected curve", () => {
    expect(resolveSigningKey(sec1Pem(TEST_SCALAR, "secp256r1"), "secp256r1")).toEqual({
      value: { scalar: TEST_SCALAR, curve: "secp256r1" },
    });
  });

  it("uses the selected curve for a key that does not name its curve", () => {
    expect(resolveSigningKey(sec1Pem(TEST_SCALAR, null), "secp256r1").value?.curve).toBe(
      "secp256r1",
    );
  });

  it("rejects a key on the other curve", () => {
    expect(resolveSigningKey(sec1Pem(TEST_SCALAR, "secp256r1"), "secp256k1").error).toBe(
      "This key is on secp256r1: switch the curve to r1.",
    );
  });

  it("rejects a scalar outside the curve order", () => {
    expect(resolveSigningKey(sec1Pem(new Uint8Array(32), "secp256k1"), "secp256k1").error).toBe(
      "This is not a valid secp256k1 private key.",
    );
  });

  it("passes on a PEM error", () => {
    expect(resolveSigningKey("hello", "secp256k1").error).toMatch(/Paste an EC private key/);
  });
});
