import { checkSellPayload, checkSwapPayload } from "@ledgerhq/hw-app-exchange";
import { describe, expect, it } from "vitest";
import { bytesToHex, toPaddedBase64Url } from "../core/bytes";
import type { Curve } from "../core/curves";
import { CLI_NONCE as NONCE, CLI_SELL_PAYLOAD, CLI_SWAP_PAYLOAD } from "../test/cliSamples";
import { TEST_SCALAR } from "../test/keys";
import { withoutSourceText } from "../test/oldJsonParse";
import { SAMPLE_PAYLOADS, encodePayloadJson, generatePayload, pendingReasonOf } from "./logic";

// samples/swap-payload-example.json and samples/sell-payload-example.json of LedgerHQ/exchange-tool.
const CLI_SWAP_SAMPLE = `{
  "payinAddress": "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq",
  "refundAddress": "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf4teq",
  "payoutAddress": "0xb794f5ea0ba39494ce839613fffba74279579268",
  "currencyFrom": "BTC",
  "currencyTo": "BAT",
  "amountToProvider": 1150,
  "amountToWallet": 6000000000000,
  "nonce": "${NONCE}"
}`;
const CLI_SELL_SAMPLE = `{
  "traderEmail": "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq",
  "inCurrency": "BTC",
  "inAmount": 1150,
  "inAddress": "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf4teq",
  "outCurrency": "EUR",
  "outAmount": {
    "coefficient": 1234,
    "exponentiel": 2
  },
  "nonce": "${NONCE}"
}`;

const hex = (...parts: string[]) => parts.join("");

const EMPTY_OUT_AMOUNT = hex("320c0a080000000000000000", "1002");

const hexOf = (type: "swap" | "sell", payload: object | string) => {
  const { bytes } = encodePayloadJson(
    type,
    typeof payload === "string" ? payload : JSON.stringify(payload),
  );
  return bytes && bytesToHex(bytes);
};

describe("encodePayloadJson", () => {
  it("encodes the swap sample of the CLI to the payload the CLI prints", () => {
    const { bytes, errors, warnings } = encodePayloadJson("swap", CLI_SWAP_SAMPLE);

    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(toPaddedBase64Url(bytes!)).toBe(CLI_SWAP_PAYLOAD);
  });

  it("encodes the sell sample of the CLI to the payload the CLI prints", () => {
    const { bytes, errors, warnings } = encodePayloadJson("sell", CLI_SELL_SAMPLE);

    expect(errors).toEqual([]);
    expect(warnings).toEqual(['Unknown field "outAmount.exponentiel" is ignored.']);
    expect(toPaddedBase64Url(bytes!)).toBe(CLI_SELL_PAYLOAD);
  });

  it("leaves out empty strings, zero amounts and an empty nonce", () => {
    expect(hexOf("swap", {})).toBe("");
    expect(hexOf("swap", { payinAddress: "", amountToProvider: 0, nonce: "" })).toBe("");
    expect(hexOf("swap", { payinAddress: null, amountToWallet: null })).toBe("");
  });

  it("always writes out_amount, with an 8-byte coefficient and exponent 2 by default", () => {
    expect(hexOf("sell", {})).toBe(EMPTY_OUT_AMOUNT);
    expect(hexOf("sell", { outAmount: null })).toBe(EMPTY_OUT_AMOUNT);
    expect(hexOf("sell", { outAmount: { coefficient: 0x0102 } })).toBe(
      hex("320c0a080000000000000102", "1002"),
    );
  });

  it("writes the given exponent and warns that the CLI would write 2", () => {
    const zero = encodePayloadJson("sell", '{ "outAmount": { "coefficient": 1, "exponent": 0 } }');
    const eight = encodePayloadJson("sell", '{ "outAmount": { "coefficient": 1, "exponent": 8 } }');

    expect(bytesToHex(zero.bytes!)).toBe("320a0a080000000000000001");
    expect(bytesToHex(eight.bytes!)).toBe(hex("320c0a080000000000000001", "1008"));
    expect(zero.warnings).toEqual([expect.stringContaining("always writes 2")]);
    expect(eight.warnings).toEqual([expect.stringContaining("always writes 2")]);
  });

  it("writes every swap field in field-number order", () => {
    expect(
      hexOf("swap", {
        nonce: "0a0b",
        amountToWallet: 258,
        amountToProvider: 1,
        currencyTo: "h",
        currencyFrom: "g",
        payoutExtraId: "f",
        payoutAddress: "e",
        refundExtraId: "d",
        refundAddress: "c",
        payinExtraId: "b",
        payinAddress: "a",
      }),
    ).toBe(
      hex(
        "0a0161",
        "120162",
        "1a0163",
        "220164",
        "2a0165",
        "320166",
        "3a0167",
        "420168",
        "4a0101",
        "52020102",
        "62020a0b",
      ),
    );
  });

  it("writes every sell field in field-number order", () => {
    expect(
      hexOf("sell", {
        inExtraId: "f",
        nonce: "0a0b",
        outAmount: { exponent: 2, coefficient: 1 },
        outCurrency: "e",
        inAddress: "d",
        inAmount: 1,
        inCurrency: "b",
        traderEmail: "a",
      }),
    ).toBe(
      hex(
        "0a0161",
        "120162",
        "1a0101",
        "220164",
        "2a0165",
        "320c0a080000000000000001",
        "1002",
        "3a020a0b",
        "420166",
      ),
    );
  });

  it("encodes strings as UTF-8", () => {
    expect(hexOf("swap", { currencyFrom: "é€" })).toBe("3a05c3a9e282ac");
  });

  it("reads integers above 2^53 exactly", () => {
    expect(hexOf("swap", '{ "amountToProvider": 18446744073709551615 }')).toBe(
      "4a08ffffffffffffffff",
    );
    expect(hexOf("swap", '{ "amountToProvider": 9007199254740993 }')).toBe("4a0720000000000001");
  });

  it("accepts a sell amount above uint64 and warns that the CLI cannot generate it", () => {
    const { bytes, warnings } = encodePayloadJson("sell", `{ "inAmount": ${2n ** 64n} }`);

    expect(bytesToHex(bytes!).startsWith("1a09010000000000000000")).toBe(true);
    expect(warnings).toEqual([expect.stringContaining('"inAmount" is above uint64')]);
  });

  it("accepts an amount above uint64 and warns that the CLI cannot generate it", () => {
    const { bytes, warnings } = encodePayloadJson(
      "swap",
      '{ "amountToWallet": 18446744073709551616 }',
    );

    expect(bytesToHex(bytes!)).toBe("5209010000000000000000");
    expect(warnings).toEqual([expect.stringContaining('"amountToWallet" is above uint64')]);
  });

  it("matches keys case-insensitively, like the CLI", () => {
    expect(hexOf("swap", '{ "CurrencyFrom": "a", "NONCE": "0a" }')).toBe(hex("3a0161", "62010a"));
    // Go also reads the long s as "s".
    expect(hexOf("swap", '{ "payinAddre\u017f\u017f": "a" }')).toBe("0a0161");
  });

  it.each([
    ['{ "currencyFrom": "a", "currencyFrom": "b" }', "currencyFrom"],
    ['{ "currencyFrom": "a", "CURRENCYFROM": "b" }', "CURRENCYFROM"],
    ['{ "amountToProvider": 1150, "amountToProvider": null }', "amountToProvider"],
    ['{ "outAmount": { "coefficient": 1, "Coefficient": 2 } }', "outAmount.Coefficient"],
    ['{ "outAmount": { "coefficient": 1 }, "outAmount": { "exponent": 2 } }', "outAmount"],
  ])("refuses a key that occurs twice, which the CLI reads differently: %s", (json, key) => {
    expect(encodePayloadJson("sell", json)).toEqual({
      bytes: null,
      errors: [expect.stringContaining(`"${key}" occurs more than once`)],
      warnings: [],
    });
  });

  it("says when the browser cannot read a large amount exactly", () => {
    withoutSourceText();

    expect(hexOf("swap", '{ "amountToProvider": 9007199254740991 }')).toBe("4a071fffffffffffff");
    expect(encodePayloadJson("swap", '{ "amountToProvider": 9007199254740992 }').errors).toEqual([
      '"amountToProvider" is above 9007199254740991, which this browser cannot read exactly: use a current version of Chrome, Firefox or Safari.',
    ]);
  });

  it("does not take a repeated key in different objects or in a string for a duplicate", () => {
    const json =
      '{ "outAmount": { "coefficient": 1 }, "extra": [{ "coefficient": 2 }, { "coefficient": 3 }], "inExtraId": "\\\"outAmount\\\"" }';

    expect(encodePayloadJson("sell", json).errors).toEqual([]);
  });

  it("warns about unknown fields", () => {
    expect(encodePayloadJson("swap", '{ "payinAdress": "a" }').warnings).toEqual([
      'Unknown field "payinAdress" is ignored.',
    ]);
    expect(encodePayloadJson("sell", '{ "currencyFrom": "BTC" }').warnings).toEqual([
      'Unknown field "currencyFrom" is ignored.',
    ]);
  });

  it.each([
    ["swap", '{ "payinAddress": 12 }', '"payinAddress" must be a string.'],
    ["swap", '{ "amountToProvider": "1150" }', /"amountToProvider" must be a non-negative integer/],
    ["swap", '{ "amountToProvider": -1 }', /"amountToProvider" must be a non-negative integer/],
    ["swap", '{ "amountToProvider": 1.5 }', /"amountToProvider" must be a non-negative integer/],
    ["swap", '{ "amountToProvider": 1e3 }', /"amountToProvider" must be a non-negative integer/],
    ["swap", '{ "amountToProvider": 1.0 }', /"amountToProvider" must be a non-negative integer/],
    ["swap", '{ "amountToProvider": -0 }', /"amountToProvider" must be a non-negative integer/],
    [
      "swap",
      '{ "amountToProvider": 0.99999999999999999 }',
      /"amountToProvider" must be a non-negative integer/,
    ],
    ["sell", '{ "outAmount": { "exponent": 2.0 } }', /"outAmount.exponent" must be a non-negative/],
    ["swap", '{ "amountToProvider": 1e40 }', /"amountToProvider" must be a non-negative integer/],
    ["swap", `{ "amountToWallet": ${2n ** 128n} }`, /"amountToWallet" must be at most/],
    ["sell", '{ "inAmount": true }', /"inAmount" must be a non-negative integer/],
    ["swap", '{ "nonce": "abc" }', /"nonce" must be hexadecimal/],
    ["swap", '{ "nonce": "zz" }', /"nonce" must be hexadecimal/],
    ["sell", `{ "nonce": "0x${NONCE}" }`, /"nonce" must be hexadecimal/],
    ["sell", '{ "nonce": 12 }', '"nonce" must be a string.'],
    ["sell", '{ "outAmount": 12.34 }', '"outAmount" must be an object.'],
    ["sell", '{ "outAmount": [1234, 2] }', '"outAmount" must be an object.'],
    [
      "sell",
      '{ "outAmount": { "coefficient": 18446744073709551616 } }',
      '"outAmount.coefficient" must be at most 18446744073709551615.',
    ],
    [
      "sell",
      '{ "outAmount": { "exponent": 4294967296 } }',
      '"outAmount.exponent" must be at most 4294967295.',
    ],
    ["swap", "[]", "The payload must be a JSON object."],
    ["swap", "null", "The payload must be a JSON object."],
    ["swap", '{ "payinAddress": ', /^Invalid JSON: /],
  ] as const)("rejects %s %s", (type, json, error) => {
    const { bytes, errors } = encodePayloadJson(type, json);

    expect(bytes).toBeNull();
    expect(errors).toEqual([expect.stringMatching(error)]);
  });

  it("reports every invalid field", () => {
    expect(encodePayloadJson("swap", '{ "payinAddress": 1, "nonce": "z" }').errors).toHaveLength(2);
  });

  it.each(["swap", "sell"] as const)("encodes the %s sample without warnings", type => {
    const { bytes, errors, warnings } = encodePayloadJson(type, SAMPLE_PAYLOADS[type]);

    expect(bytes).not.toBeNull();
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });
});

describe("generatePayload", () => {
  const generate = (type: "swap" | "sell", curve: Curve, format: "jwt" | "raw") => {
    const { bytes } = encodePayloadJson(type, SAMPLE_PAYLOADS[type]);
    const generated = generatePayload(bytes!, { scalar: TEST_SCALAR, curve }, format);
    const check = type === "sell" ? checkSellPayload : checkSwapPayload;
    return {
      ...generated,
      report: check({
        payload: generated.payload,
        signature: generated.signature,
        partnerPublicKey: { curve, data: generated.publicKey },
      }),
    };
  };

  it.each([
    ["swap", "secp256k1"],
    ["swap", "secp256r1"],
    ["sell", "secp256k1"],
    ["sell", "secp256r1"],
  ] as const)("generates a %s payload on %s that the checker accepts", (type, curve) => {
    const { payload, signature, report } = generate(type, curve, "jwt");

    expect(report).toMatchObject({ valid: true, issues: [] });
    expect(payload).toMatch(/^[A-Za-z0-9_-]+=*$/);
    expect(signature).toMatch(/^[A-Za-z0-9_-]{86}==$/);
  });

  it("generates the payload the CLI prints for its swap sample", () => {
    const { bytes } = encodePayloadJson("swap", CLI_SWAP_SAMPLE);

    expect(
      generatePayload(bytes!, { scalar: TEST_SCALAR, curve: "secp256k1" }, "jwt").payload,
    ).toBe(CLI_SWAP_PAYLOAD);
  });

  it("signs the payload without the dot in raw format", () => {
    expect(generate("swap", "secp256k1", "raw").report.issues).toEqual([
      expect.objectContaining({ code: "SIGNATURE_WITHOUT_DOT_PREFIX" }),
    ]);
  });
});

describe("pendingReasonOf", () => {
  const ready = { json: "{}", pem: "pem", hasPayloadErrors: false, keyError: null };

  it.each([
    [{ ...ready, json: "" }, "Enter the payload as JSON, or load the sample."],
    [{ ...ready, hasPayloadErrors: true }, "Fix the payload to generate it."],
    [{ ...ready, pem: "" }, "Paste the private key to sign the payload."],
    [{ ...ready, keyError: "bad" }, "Fix the private key to sign the payload."],
    [ready, null],
  ])("returns the first missing input", (inputs, reason) => {
    expect(pendingReasonOf(inputs)).toBe(reason);
  });
});
