import { readFileSync } from "node:fs";
import { sha256 } from "@noble/hashes/sha2";
import { describe, expect, it } from "vitest";
import { bytesToHex, parseBase64, toPaddedBase64Url, utf8ToBytes } from "../src/core/bytes";
import { CURVE_IMPLEMENTATIONS, type Curve } from "../src/core/curves";
import { publicKeyOf, resolveSigningKey } from "../src/core/privateKey";
import type { SignFormat } from "../src/core/sign";
import { encodePayloadJson, generatePayload, type GenerateType } from "../src/generate/logic";
import { cliCheck, cliGenerate, cliHex, privateKeyPath, readSample, writeJson } from "./cli";
import { TEXT_ALPHABET, randomSource } from "./random";

const CURVES: Curve[] = ["secp256k1", "secp256r1"];
const FORMATS: SignFormat[] = ["jwt", "raw"];
const UINT64_MAX = 2n ** 64n - 1n;
const NONCE = "350aea0c97f747f1d0f760814614a47523801b1aeb7d0bcbbaa2a4f46bf8184b";

/** JSON text with bigint values written as integer literals. */
const toJson = (value: object) =>
  JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "bigint" ? `#integer#${item}` : item,
  ).replace(/"#integer#(\d+)"/g, "$1");

type Case = { name: string; type: GenerateType; json: string };

const SAMPLE_CASES: Case[] = [
  { name: "swap sample", type: "swap", json: readSample("swap-payload-example.json") },
  { name: "sell sample", type: "sell", json: readSample("sell-payload-example.json") },
];

const EDGE_CASES: Case[] = [
  { name: "empty swap", type: "swap", json: "{}" },
  { name: "empty sell", type: "sell", json: "{}" },
  {
    name: "swap with every field",
    type: "swap",
    json: toJson({
      payinAddress: "payin",
      payinExtraId: "memo 1",
      refundAddress: "refund",
      refundExtraId: "memo 2",
      payoutAddress: "payout",
      payoutExtraId: "memo 3",
      currencyFrom: "XRP",
      currencyTo: "XLM",
      amountToProvider: UINT64_MAX,
      amountToWallet: 2n ** 63n,
      nonce: NONCE,
    }),
  },
  {
    name: "sell with every field",
    type: "sell",
    json: toJson({
      traderEmail: "trader@example.com",
      inCurrency: "XRP",
      inAmount: UINT64_MAX,
      inAddress: "rAddress",
      outCurrency: "EUR",
      outAmount: { coefficient: UINT64_MAX, exponent: 2 },
      nonce: NONCE,
      inExtraId: "memo",
    }),
  },
  {
    name: "swap with zero amounts",
    type: "swap",
    json: '{"amountToProvider":0,"amountToWallet":0}',
  },
  {
    name: "swap with null fields",
    type: "swap",
    json: '{"payinAddress":null,"amountToWallet":null}',
  },
  { name: "sell without coefficient", type: "sell", json: '{"outAmount":{}}' },
  { name: "sell with a null out amount", type: "sell", json: '{"outAmount":null}' },
  {
    name: "swap with keys in another case",
    type: "swap",
    json: `{"PAYINADDRESS":"a","Nonce":"${NONCE}"}`,
  },
  { name: "swap with unknown fields", type: "swap", json: '{"payinAdress":"a","extra":{"b":1}}' },
  {
    name: "swap with non-ASCII text",
    type: "swap",
    json: '{"payinAddress":"é€😀","payinExtraId":"\\u00e9\\n\\""}',
  },
  { name: "swap with a short nonce", type: "swap", json: '{"nonce":"0a0b"}' },
  {
    name: "swap with an uppercase nonce",
    type: "swap",
    json: `{"nonce":"${NONCE.toUpperCase()}"}`,
  },
  ...[255n, 256n, 65535n, 65536n, 2n ** 32n, 2n ** 56n - 1n, 2n ** 56n].map(amount => ({
    name: `sell with amount ${amount}`,
    type: "sell" as const,
    json: toJson({ inAmount: amount, outAmount: { coefficient: amount } }),
  })),
];

function randomCases(type: GenerateType, count: number): Case[] {
  const { below, bytes, text: textOf } = randomSource(type === "swap" ? 1 : 2);
  const text = () => textOf(TEXT_ALPHABET);
  const integer = () => BigInt(`0x${bytesToHex(bytes(below(8) + 1))}`);
  const hex = () => bytesToHex(bytes(below(4) === 0 ? below(40) : 32));
  // Each field is left out one time in five.
  const pick = (fields: Record<string, () => unknown>) =>
    Object.fromEntries(
      Object.entries(fields).flatMap(([key, value]) => (below(5) === 0 ? [] : [[key, value()]])),
    );

  const swap = () =>
    pick({
      payinAddress: text,
      payinExtraId: text,
      refundAddress: text,
      refundExtraId: text,
      payoutAddress: text,
      payoutExtraId: text,
      currencyFrom: text,
      currencyTo: text,
      amountToProvider: integer,
      amountToWallet: integer,
      nonce: hex,
    });
  const sell = () =>
    pick({
      traderEmail: text,
      inCurrency: text,
      inAmount: integer,
      inAddress: text,
      outCurrency: text,
      outAmount: () => pick({ coefficient: integer }),
      nonce: hex,
      inExtraId: text,
    });

  return Array.from({ length: count }, (_, index) => ({
    name: `random ${type} ${index}`,
    type,
    json: toJson(type === "swap" ? swap() : sell()),
  }));
}

const CASES = [...SAMPLE_CASES, ...EDGE_CASES];
const RANDOM_CASES = [...randomCases("swap", 150), ...randomCases("sell", 150)];

const signingKeyOf = (curve: Curve) => {
  const key = resolveSigningKey(readFileSync(privateKeyPath(curve), "utf8"), curve);
  if (!key.value) throw new Error(key.error);
  return key.value;
};

const signedMessageOf = (payload: string, format: SignFormat) =>
  sha256(utf8ToBytes(format === "jwt" ? `.${payload}` : payload));

const webPayloadOf = ({ type, json }: Case) => {
  const { bytes, errors } = encodePayloadJson(type, json);
  if (!bytes) throw new Error(errors.join(" "));
  return bytes;
};

describe("generate", () => {
  it.each(CASES)("writes the payload of the CLI: $name", testCase => {
    const cli = cliGenerate(testCase.type, "secp256k1", "jwt", writeJson(testCase.json));

    expect(toPaddedBase64Url(webPayloadOf(testCase))).toBe(cli.payload);
  });

  it("writes the payload of the CLI for random inputs", () => {
    const mismatches = RANDOM_CASES.filter(testCase => {
      const cli = cliGenerate(testCase.type, "secp256k1", "jwt", writeJson(testCase.json));
      return toPaddedBase64Url(webPayloadOf(testCase)) !== cli.payload;
    });

    expect(mismatches.map(({ json }) => json)).toEqual([]);
  });

  describe.each(CURVES)("on %s", curve => {
    describe.each(FORMATS)("in %s format", format => {
      it.each(CASES)("signs what the CLI accepts: $name", testCase => {
        const { payload, signature } = generatePayload(
          webPayloadOf(testCase),
          signingKeyOf(curve),
          format,
        );

        expect(cliCheck(curve, format, payload, signature)).toBe(true);
      });

      it.each(CASES)("accepts what the CLI signs: $name", testCase => {
        const jsonPath = writeJson(testCase.json);
        const publicKey = publicKeyOf(signingKeyOf(curve).scalar, curve);
        // The CLI drops the leading zero bytes of r and s: about 1 signature in 128 is too short.
        let signature: Uint8Array | null = null;
        let payload = "";
        for (let attempt = 0; signature?.length !== 64 && attempt < 10; attempt++) {
          const cli = cliGenerate(testCase.type, curve, format, jsonPath);
          payload = cli.payload;
          signature = parseBase64(cli.signature.replaceAll("-", "+").replaceAll("_", "/"));
        }

        expect(signature).toHaveLength(64);
        expect(
          CURVE_IMPLEMENTATIONS[curve].verify(
            signature!,
            signedMessageOf(payload, format),
            publicKey,
            { prehash: false, lowS: false, format: "compact" },
          ),
        ).toBe(true);
      });
    });

    it("rejects a signature of another payload, like the CLI", () => {
      const [first, second] = CASES;
      const { signature } = generatePayload(webPayloadOf(first!), signingKeyOf(curve), "jwt");

      expect(cliCheck(curve, "jwt", toPaddedBase64Url(webPayloadOf(second!)), signature)).toBe(
        false,
      );
    });
  });
});

describe("keys", () => {
  it.each(CURVES)("reads the %s sample private key like the CLI", curve => {
    const { scalar } = signingKeyOf(curve);

    expect(bytesToHex(scalar)).toBe(cliHex(curve, "private"));
    expect(bytesToHex(publicKeyOf(scalar, curve))).toBe(cliHex(curve, "public"));
  });
});
