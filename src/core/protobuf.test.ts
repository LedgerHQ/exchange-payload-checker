import { hexToBytes } from "@noble/hashes/utils";
import { describe, expect, it } from "vitest";
import { bytesToHex, concatBytes } from "./bytes";
import {
  allBytes,
  bytesField,
  lastBytes,
  lastVarint,
  mergedMessage,
  messageField,
  readFields,
  stringField,
  uint32Field,
} from "./protobuf";

describe("readFields", () => {
  it("reads back what the writers wrote", () => {
    const fields = readFields(
      concatBytes(
        stringField(1, "a"),
        bytesField(2, Uint8Array.of(1, 2)),
        uint32Field(3, 4294967295),
        messageField(4, uint32Field(1, 300)),
      ),
    )!;

    expect(bytesToHex(lastBytes(fields, 1))).toBe("61");
    expect(bytesToHex(lastBytes(fields, 2))).toBe("0102");
    expect(lastVarint(fields, 3)).toBe(4294967295n);
    expect(lastVarint(readFields(mergedMessage(fields, 4)!)!, 1)).toBe(300n);
  });

  it.each([127, 128, 16383, 16384])("writes and reads back a %i-byte field", length => {
    const text = "a".repeat(length);
    const bytes = stringField(1, text);

    expect(bytes.length).toBe(1 + (length < 128 ? 1 : length < 16384 ? 2 : 3) + length);
    expect(new TextDecoder().decode(lastBytes(readFields(bytes)!, 1))).toBe(text);
  });

  it("returns defaults for absent fields", () => {
    const fields = readFields(new Uint8Array())!;

    expect(lastBytes(fields, 1)).toHaveLength(0);
    expect(lastVarint(fields, 1)).toBe(0n);
    expect(mergedMessage(fields, 1)).toBeNull();
  });

  it("keeps the last value of a field and merges an embedded message", () => {
    const fields = readFields(
      concatBytes(stringField(1, "a"), stringField(1, "b"), messageField(2, uint32Field(1, 1))),
    )!;
    const twice = readFields(
      concatBytes(messageField(2, uint32Field(1, 1)), messageField(2, uint32Field(2, 2))),
    )!;
    const merged = readFields(mergedMessage(twice, 2)!)!;

    expect(bytesToHex(lastBytes(fields, 1))).toBe("62");
    expect([lastVarint(merged, 1), lastVarint(merged, 2)]).toEqual([1n, 2n]);
  });

  it("ignores a field written with another wire type and skips fixed-width fields", () => {
    // field 1 as varint 5, field 2 as fixed32, field 3 as fixed64, then field 4 "a"
    const fields = readFields(hexToBytes("08051501020304190102030405060708220161"))!;

    expect(lastBytes(fields, 1)).toHaveLength(0);
    expect(bytesToHex(lastBytes(fields, 4))).toBe("61");
  });

  it("skips a group, nested groups included, like an unknown field", () => {
    // group 1 holding field 2 = varint 1 and group 3, then field 4 "a"
    const fields = readFields(hexToBytes("0b10011b1c0c220161"))!;

    expect([...fields.keys()]).toEqual([4]);
  });

  it("reads a 10-byte varint up to 2^64 - 1 and the largest field number", () => {
    const fields = readFields(hexToBytes(`08${"ff".repeat(9)}01f8ffffff0f01`))!;

    expect(lastVarint(fields, 1)).toBe(2n ** 64n - 1n);
    expect(lastVarint(fields, 2 ** 29 - 1)).toBe(1n);
  });

  it("keeps every value of a repeated field in wire order", () => {
    const fields = readFields(hexToBytes("0a01610a0162"))!;

    expect(allBytes(fields, 1).map(bytesToHex)).toEqual(["61", "62"]);
  });

  it.each([
    ["a truncated length-delimited field", "0a056162"],
    ["a truncated varint", "0880"],
    ["a varint longer than 10 bytes", "08" + "ff".repeat(10) + "01"],
    ["a varint above 64 bits", `08${"ff".repeat(9)}02`],
    ["a truncated fixed32", "150102"],
    ["field number 0", "0200"],
    ["a field number above 2^29 - 1", "808080801001"],
    ["a group that does not end", "0b0801"],
    ["a group closed with another field number", "0b14"],
    ["an end of group without a start", "0c"],
  ])("rejects %s", (_name, hex) => {
    expect(readFields(hexToBytes(hex))).toBeNull();
  });
});
