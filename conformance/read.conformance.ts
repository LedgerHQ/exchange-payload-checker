import { describe, expect, it } from "vitest";
import { concatBytes, toPaddedBase64Url } from "../src/core/bytes";
import { bytesField, messageField, stringField, uint32Field } from "../src/core/protobuf";
import { readPayload, type ReadType } from "../src/read/logic";
import { cliGenerate, cliRead, samplePath } from "./cli";
import { TEXT_ALPHABET, randomSource } from "./random";

// Characters that Go's JSON encoder escapes in its own way.
const ALPHABET = [...TEXT_ALPHABET, "\b", "\f", "\r", "\u0001", "\u007f", "\u2028", "\u2029"];

type Case = { type: ReadType; payload: string };

function randomCases(type: ReadType, count: number): Case[] {
  // A different seed per type, so the three generators make different payloads.
  const random = randomSource({ swap: 11, sell: 12, fund: 13 }[type]);
  const text = () => random.text(ALPHABET);
  const amount = () => random.bytes(random.below(9));
  // One nonce in ten has a size the CLI refuses.
  const nonce = () => random.bytes(random.below(10) === 0 ? random.below(40) : 32);
  const coefficient = () => random.bytes([2, 4, 8, 8, 8, 3][random.below(6)]!);

  const builders: Record<ReadType, () => Uint8Array> = {
    swap: () =>
      concatBytes(
        ...[1, 2, 3, 4, 5, 6, 7, 8].map(fieldNumber => stringField(fieldNumber, text())),
        bytesField(9, amount()),
        bytesField(10, amount()),
        bytesField(12, nonce()),
      ),
    sell: () =>
      concatBytes(
        stringField(1, text()),
        stringField(2, text()),
        bytesField(3, amount()),
        stringField(4, text()),
        stringField(5, text()),
        messageField(
          6,
          concatBytes(bytesField(1, coefficient()), uint32Field(2, random.below(2 ** 32))),
        ),
        bytesField(7, random.below(10) === 0 ? new Uint8Array() : nonce()),
        stringField(8, text()),
      ),
    fund: () =>
      concatBytes(
        stringField(1, text()),
        stringField(2, text()),
        stringField(3, text()),
        bytesField(4, amount()),
        stringField(5, text()),
        bytesField(6, nonce()),
        stringField(7, text()),
      ),
  };

  return Array.from({ length: count }, () => ({
    type,
    payload: toPaddedBase64Url(builders[type]()),
  }));
}

const CASES = [
  ...randomCases("swap", 100),
  ...randomCases("sell", 100),
  ...randomCases("fund", 100),
];

const sampleCase = (type: "swap" | "sell"): Case => ({
  type,
  payload: cliGenerate(type, "secp256k1", "jwt", samplePath(`${type}-payload-example.json`))
    .payload,
});

const toStandard = (text: string) => text.replaceAll("-", "+").replaceAll("_", "/");

/** The same bytes in the four encodings the CLI tells apart. */
const encodingsOf = (payload: string) => {
  const unpadded = payload.replace(/=+$/, "");
  return [payload, unpadded, toStandard(payload), toStandard(unpadded)];
};

/** The warnings that say the CLI does not read the payload. */
const CLI_REFUSES = /refuses to read|cannot read|only reads/;

describe("read", () => {
  it.each([sampleCase("swap"), sampleCase("sell")])(
    "prints the JSON of the CLI for its $type sample",
    ({ type, payload }) => {
      const cli = cliRead(type, payload);

      expect(cli).not.toBeNull();
      expect(readPayload(type, payload)).toMatchObject({ ...cli, warnings: [] });
    },
  );

  it("prints the JSON and the encoding of the CLI for random payloads", () => {
    const results = CASES.flatMap(({ type, payload }) =>
      encodingsOf(payload).map(encoded => ({
        type,
        encoded,
        cli: cliRead(type, encoded),
        web: readPayload(type, encoded),
      })),
    );
    const mismatches = results.filter(({ cli, web }) =>
      cli
        ? web.json !== cli.json ||
          web.format !== cli.format ||
          web.warnings.some(warning => CLI_REFUSES.test(warning))
        : // The CLI refuses the payload: this page explains why.
          web.error === undefined && !web.warnings.some(warning => CLI_REFUSES.test(warning)),
    );

    expect(mismatches).toEqual([]);
    expect(results.filter(({ cli }) => cli).length).toBeGreaterThan(results.length / 2);
  });

  it("skips groups and fixed-width fields like the CLI", () => {
    const { payload } = sampleCase("swap");
    const bytes = Buffer.from(payload, "base64url");
    // group 40 holding a varint and group 41, then a fixed32 field 42 and a fixed64 field 43
    const extra = Buffer.from("c3020801cb02cc02c402d50201020304d9020102030405060708", "hex");
    const withExtra = toPaddedBase64Url(concatBytes(bytes, extra));
    const cli = cliRead("swap", withExtra);

    expect(cli).not.toBeNull();
    expect(readPayload("swap", withExtra)).toMatchObject({ ...cli, warnings: [] });
  });

  it("refuses a payload cut short, which the CLI prints in part", () => {
    const { payload } = sampleCase("sell");
    const results = Array.from({ length: 40 }, (_, cut) =>
      payload.slice(0, payload.length - 1 - cut),
    ).map(cutPayload => ({
      cutPayload,
      cli: cliRead("sell", cutPayload),
      web: readPayload("sell", cutPayload),
    }));

    // Where the CLI prints JSON, this page either prints the same or refuses the payload.
    expect(
      results.filter(({ cli, web }) => cli && web.json !== cli.json && web.error === undefined),
    ).toEqual([]);
  });

  it.each(["", "!", "A", "AAAA=", "A==="])("rejects %j like the CLI", payload => {
    const cli = cliRead("swap", payload);
    const web = readPayload("swap", payload);

    expect(cli === null).toBe(web.error !== undefined || web.warnings.length > 0);
  });
});
