import { hexToBytes } from "@noble/hashes/utils";
import { describe, expect, it } from "vitest";
import { concatBytes, toPaddedBase64Url } from "../core/bytes";
import { bytesField, messageField, stringField, uint32Field } from "../core/protobuf";
import {
  CLI_NONCE,
  CLI_SELL_JSON,
  CLI_SELL_PAYLOAD,
  CLI_SWAP_JSON,
  CLI_SWAP_PAYLOAD,
} from "../test/cliSamples";
import { readPayload } from "./logic";

const NONCE = hexToBytes(CLI_NONCE);
const payloadOf = (...fields: Uint8Array[]) => toPaddedBase64Url(concatBytes(...fields));
const outAmount = (coefficient: number[], exponent: number) =>
  messageField(
    6,
    concatBytes(bytesField(1, Uint8Array.from(coefficient)), uint32Field(2, exponent)),
  );

const NOT_PROTOBUF =
  "The payload is base64 but not a complete protobuf message: it may be cut short, have extra bytes at the end, or be in another format.";

describe("readPayload", () => {
  it("prints the swap sample like the CLI", () => {
    expect(readPayload("swap", CLI_SWAP_PAYLOAD)).toEqual({
      json: CLI_SWAP_JSON,
      format: "Url",
      warnings: [],
    });
  });

  it("prints the sell sample like the CLI", () => {
    expect(readPayload("sell", CLI_SELL_PAYLOAD)).toEqual({
      json: CLI_SELL_JSON,
      format: "RawUrl",
      warnings: [],
    });
  });

  it("prints a fund payload with the fields in the order of the CLI", () => {
    const payload = payloadOf(
      stringField(1, "12343456"),
      stringField(2, "John Doe"),
      stringField(3, "BTC"),
      bytesField(4, Uint8Array.of(0x04, 0x7e)),
      stringField(5, "bc1q"),
      bytesField(6, NONCE),
      stringField(7, "memo"),
    );

    expect(readPayload("fund", payload)).toMatchObject({
      json: `{"userId":"12343456","accountName":"John Doe","inCurrency":"BTC","inAmount":1150,"inAddress":"bc1q","inExtraId":"memo","nonce":"${CLI_NONCE}"}`,
      warnings: [],
    });
  });

  it("escapes text like Go", () => {
    const payload = payloadOf(stringField(1, '<a href="x">&\n\u2028é'), bytesField(12, NONCE));

    expect(readPayload("swap", payload).json).toContain(
      '"payinAddress":"\\u003ca href=\\"x\\"\\u003e\\u0026\\n\\u2028é"',
    );
  });

  it("reports standard base64", () => {
    const standard = CLI_SWAP_PAYLOAD.replaceAll("-", "+").replaceAll("_", "/");

    expect(readPayload("swap", standard)).toMatchObject({
      json: CLI_SWAP_JSON,
      format: "Std",
      warnings: [expect.stringContaining("standard base64")],
    });
  });

  it("prints amounts above uint64 exactly and warns", () => {
    const payload = payloadOf(
      bytesField(9, hexToBytes("010000000000000000")),
      bytesField(12, NONCE),
    );

    expect(readPayload("swap", payload)).toMatchObject({
      json: expect.stringContaining('"amountToProvider":18446744073709551616,'),
      warnings: [expect.stringContaining('"amountToProvider" is above uint64')],
    });
  });

  it.each([
    ["swap", payloadOf(stringField(7, "BTC")), /nonce is 0 bytes/],
    ["swap", payloadOf(stringField(11, "OtXpAvlovk")), /legacy nonce/],
    ["fund", payloadOf(bytesField(6, NONCE.subarray(1))), /nonce is 31 bytes/],
    ["sell", payloadOf(bytesField(7, NONCE)), /no "out_amount"/],
    ["sell", payloadOf(outAmount([1, 2, 3], 2)), /coefficient of "out_amount" is 3 bytes/],
  ] as const)("warns when the CLI would refuse a %s payload", (type, payload, warning) => {
    expect(readPayload(type, payload)).toMatchObject({
      json: expect.any(String),
      warnings: expect.arrayContaining([expect.stringMatching(warning)]),
    });
  });

  it("reads the nonce sizes the CLI accepts, and says Ledger Live needs 32 bytes", () => {
    expect(readPayload("sell", payloadOf(outAmount([0x04, 0xd2], 2)))).toMatchObject({
      json: '{"traderEmail":"","inCurrency":"","inAmount":0,"inAddress":"","outCurrency":"","outAmount":{"coefficient":1234,"exponent":2},"nonce":"","inExtraId":""}',
      warnings: [
        "The nonce is 0 bytes: the exchange-tool CLI reads it, but Ledger Live and the Exchange app need 32.",
      ],
    });
    expect(readPayload("swap", payloadOf(bytesField(12, NONCE.subarray(0, 5))))).toMatchObject({
      json: expect.stringContaining(`"nonce":"${CLI_NONCE.slice(0, 10)}"`),
      warnings: [
        "The nonce is 5 bytes: the exchange-tool CLI reads it, but Ledger Live and the Exchange app need 32.",
      ],
    });
  });

  it("keeps a byte order mark at the start of a text field, like the CLI", () => {
    expect(
      readPayload("swap", payloadOf(stringField(1, "\ufeffbc1q"), bytesField(12, NONCE))).json,
    ).toContain('"payinAddress":"\ufeffbc1q"');
  });

  it.each([
    ["text that is not base64", "not base64!", "The payload is not base64url or base64."],
    ["bytes that are not protobuf", "CgU", NOT_PROTOBUF],
    ["a payload cut short", CLI_SELL_PAYLOAD.slice(0, -2), NOT_PROTOBUF],
    [
      "an out_amount that is not protobuf",
      payloadOf(messageField(6, Uint8Array.of(0x0a, 0x05))),
      'The "out_amount" field is not a valid message: check the exchange type.',
    ],
    [
      "an earlier value of a text field that is not UTF-8",
      payloadOf(bytesField(1, Uint8Array.of(0xff)), stringField(1, "a")),
      "A text field of the payload is not UTF-8: check the exchange type.",
    ],
    [
      "text that is not UTF-8",
      payloadOf(bytesField(1, Uint8Array.of(0xff, 0xfe))),
      "A text field of the payload is not UTF-8: check the exchange type.",
    ],
  ])("rejects %s", (_name, payload, error) => {
    expect(readPayload("sell", payload)).toEqual({ error });
  });
});
