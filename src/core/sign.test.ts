import { secp256k1 } from "@noble/curves/secp256k1";
import { sha256 } from "@noble/hashes/sha2";
import { utf8ToBytes } from "@noble/hashes/utils";
import { describe, expect, it } from "vitest";
import { TEST_SCALAR } from "../test/keys";
import { bytesToHex } from "./bytes";
import { CURVE_IMPLEMENTATIONS, type Curve } from "./curves";
import { publicKeyOf } from "./privateKey";
import { isLongEnoughForDevice, signPayload, type SignFormat } from "./sign";

const PAYLOAD = "CgNhYmM=";

const verifies = (signature: Uint8Array, message: string, curve: Curve) =>
  CURVE_IMPLEMENTATIONS[curve].verify(
    signature,
    sha256(utf8ToBytes(message)),
    publicKeyOf(TEST_SCALAR, curve),
    { prehash: false, lowS: false, format: "compact" },
  );

describe("signPayload", () => {
  it.each([
    ["secp256k1", "jwt", `.${PAYLOAD}`],
    ["secp256k1", "raw", PAYLOAD],
    ["secp256r1", "jwt", `.${PAYLOAD}`],
    ["secp256r1", "raw", PAYLOAD],
  ] as [Curve, SignFormat, string][])(
    "signs with %s in %s format",
    (curve, format, signedMessage) => {
      const signature = signPayload(PAYLOAD, { scalar: TEST_SCALAR, curve }, format);

      expect(signature).toHaveLength(64);
      expect(verifies(signature, signedMessage, curve)).toBe(true);
    },
  );

  it("is deterministic", () => {
    const key = { scalar: TEST_SCALAR, curve: "secp256k1" } as const;

    expect(signPayload(PAYLOAD, key, "jwt")).toEqual(signPayload(PAYLOAD, key, "jwt"));
  });

  it.each(["secp256k1", "secp256r1"] as Curve[])(
    "writes s in the lower half of the %s order",
    curve => {
      const order = CURVE_IMPLEMENTATIONS[curve].CURVE.n;
      for (let index = 0; index < 50; index++) {
        const signature = signPayload(`payload-${index}`, { scalar: TEST_SCALAR, curve }, "jwt");
        const s = BigInt(`0x${bytesToHex(signature.subarray(32))}`);

        expect(s <= order / 2n).toBe(true);
      }
    },
  );

  it("never returns r or s starting with a zero byte", () => {
    const key = { scalar: TEST_SCALAR, curve: "secp256k1" } as const;
    const payloads = Array.from({ length: 600 }, (_, index) => `payload-${index}`);
    const plainSignature = (payload: string) =>
      secp256k1
        .sign(sha256(utf8ToBytes(`.${payload}`)), TEST_SCALAR, { prehash: false })
        .toCompactRawBytes();
    const retried = payloads.filter(payload => {
      const signature = plainSignature(payload);
      return signature[0] === 0 || signature[32] === 0;
    });

    expect(retried.length).toBeGreaterThan(0);
    for (const payload of retried) {
      const signature = signPayload(payload, key, "jwt");

      expect(signature[0]).not.toBe(0);
      expect(signature[32]).not.toBe(0);
      expect(verifies(signature, `.${payload}`, "secp256k1")).toBe(true);
    }
  });
});

describe("isLongEnoughForDevice", () => {
  it.each([
    [66, false],
    [67, true],
    [72, true],
  ])("takes %i bytes: %s", (length, accepted) => {
    expect(isLongEnoughForDevice(new Uint8Array(length))).toBe(accepted);
  });
});
