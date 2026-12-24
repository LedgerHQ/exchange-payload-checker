import { concatBytes, utf8ToBytes } from "./bytes";

const WIRE_VARINT = 0;
const WIRE_LENGTH_DELIMITED = 2;

const EMPTY = new Uint8Array();

function encodeVarint(value: number): Uint8Array {
  const bytes: number[] = [];
  let rest = value;
  while (rest > 0x7f) {
    bytes.push((rest & 0x7f) | 0x80);
    rest >>>= 7;
  }
  bytes.push(rest);
  return Uint8Array.from(bytes);
}

const tag = (fieldNumber: number, wireType: number) => encodeVarint((fieldNumber << 3) | wireType);

/** An embedded message is written even when empty: only scalar defaults are left out in proto3. */
export const messageField = (fieldNumber: number, message: Uint8Array): Uint8Array =>
  concatBytes(tag(fieldNumber, WIRE_LENGTH_DELIMITED), encodeVarint(message.length), message);

export const bytesField = (fieldNumber: number, bytes: Uint8Array): Uint8Array =>
  bytes.length === 0 ? EMPTY : messageField(fieldNumber, bytes);

export const stringField = (fieldNumber: number, text: string): Uint8Array =>
  bytesField(fieldNumber, utf8ToBytes(text));

export const uint32Field = (fieldNumber: number, value: number): Uint8Array =>
  value === 0 ? EMPTY : concatBytes(tag(fieldNumber, WIRE_VARINT), encodeVarint(value));

const WIRE_FIXED64 = 1;
const WIRE_FIXED32 = 5;

export type WireValue =
  | { varint: bigint; bytes?: undefined }
  | { varint?: undefined; bytes: Uint8Array };

/** Every value of each field number, in wire order. */
export type WireFields = Map<number, WireValue[]>;

const MAX_FIELD_NUMBER = 2 ** 29 - 1;
const WIRE_START_GROUP = 3;
const WIRE_END_GROUP = 4;

function readVarint(bytes: Uint8Array, offset: number): { value: bigint; next: number } | null {
  let value = 0n;
  for (let index = 0; index < 10; index++) {
    const byte = bytes[offset + index];
    if (byte === undefined) return null;
    // The 10th byte only holds the 64th bit: more overflows, which Go refuses.
    if (index === 9 && byte > 1) return null;
    value |= BigInt(byte & 0x7f) << BigInt(7 * index);
    if (byte < 0x80) return { value: BigInt.asUintN(64, value), next: offset + index + 1 };
  }
  return null;
}

type FieldHeader = { fieldNumber: number; wireType: number; next: number };

function readHeader(bytes: Uint8Array, offset: number): FieldHeader | null {
  const key = readVarint(bytes, offset);
  if (!key) return null;
  const fieldNumber = Number(key.value >> 3n);
  if (fieldNumber === 0 || fieldNumber > MAX_FIELD_NUMBER) return null;
  return { fieldNumber, wireType: Number(key.value & 7n), next: key.next };
}

/**
 * Reads the value after a field header. Fixed-width values and groups are skipped: no message of the
 * Exchange app has one, so they are unknown fields, which Go also skips.
 */
function readValue(
  bytes: Uint8Array,
  header: FieldHeader,
): { value: WireValue | null; next: number } | null {
  if (header.wireType === WIRE_VARINT) {
    const varint = readVarint(bytes, header.next);
    return varint && { value: { varint: varint.value }, next: varint.next };
  }
  if (header.wireType === WIRE_LENGTH_DELIMITED) {
    const length = readVarint(bytes, header.next);
    if (!length) return null;
    const end = length.next + Number(length.value);
    if (end > bytes.length) return null;
    return { value: { bytes: bytes.subarray(length.next, end) }, next: end };
  }
  if (header.wireType === WIRE_FIXED64 || header.wireType === WIRE_FIXED32) {
    const next = header.next + (header.wireType === WIRE_FIXED64 ? 8 : 4);
    return next > bytes.length ? null : { value: null, next };
  }
  if (header.wireType === WIRE_START_GROUP) {
    let offset = header.next;
    for (;;) {
      const inner = readHeader(bytes, offset);
      if (!inner) return null;
      if (inner.wireType === WIRE_END_GROUP) {
        return inner.fieldNumber === header.fieldNumber ? { value: null, next: inner.next } : null;
      }
      const skipped = readValue(bytes, inner);
      if (!skipped) return null;
      offset = skipped.next;
    }
  }
  return null;
}

/** Reads the fields of a message without a schema, or null when the bytes are not valid protobuf. */
export function readFields(bytes: Uint8Array): WireFields | null {
  const fields: WireFields = new Map();

  let offset = 0;
  while (offset < bytes.length) {
    const header = readHeader(bytes, offset);
    const read = header && readValue(bytes, header);
    if (!header || !read) return null;
    if (read.value) {
      fields.set(header.fieldNumber, [...(fields.get(header.fieldNumber) ?? []), read.value]);
    }
    offset = read.next;
  }
  return fields;
}

const valuesOf = (fields: WireFields, fieldNumber: number) => fields.get(fieldNumber) ?? [];

/** Every value written for a bytes or string field, in wire order. */
export const allBytes = (fields: WireFields, fieldNumber: number): Uint8Array[] =>
  valuesOf(fields, fieldNumber).flatMap(({ bytes }) => (bytes ? [bytes] : []));

/** The last value written for a bytes or string field, empty when it is absent. */
export const lastBytes = (fields: WireFields, fieldNumber: number): Uint8Array =>
  allBytes(fields, fieldNumber).at(-1) ?? EMPTY;

export function lastVarint(fields: WireFields, fieldNumber: number): bigint {
  const values = valuesOf(fields, fieldNumber).flatMap(({ varint }) =>
    varint === undefined ? [] : [varint],
  );
  return values.at(-1) ?? 0n;
}

/** An embedded message written several times is merged, which equals decoding the joined bytes. */
export function mergedMessage(fields: WireFields, fieldNumber: number): Uint8Array | null {
  const parts = valuesOf(fields, fieldNumber).flatMap(({ bytes }) => (bytes ? [bytes] : []));
  return parts.length === 0 ? null : concatBytes(...parts);
}
