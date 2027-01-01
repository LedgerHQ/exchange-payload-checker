import {
  bigIntToBytes,
  bigIntToFixedBytes,
  concatBytes,
  parseHex,
  toPaddedBase64Url,
} from "../core/bytes";
import { publicKeyOf, type SigningKey } from "../core/privateKey";
import { bytesField, messageField, stringField, uint32Field } from "../core/protobuf";
import { signPayload, type SignFormat } from "../core/sign";
import { NotDigits, duplicateKeysOf, foldKey, parseJson } from "./json";

export type GenerateType = "swap" | "sell";

const UINT64_MAX = 2n ** 64n - 1n;
/** The Exchange app reads an amount on at most 16 bytes. */
const AMOUNT_MAX = 2n ** 128n - 1n;
const UINT32_MAX = 2n ** 32n - 1n;
const UINT64_BYTES = 8;
/** The exchange-tool CLI ignores `outAmount.exponent` and always writes this value. */
const CLI_EXPONENT = 2n;

type JsonObject = Record<string, unknown>;

const isJsonObject = (value: unknown): value is JsonObject =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  !(value instanceof NotDigits);

type Report = { errors: string[]; warnings: string[] };

type FieldReader = {
  string: (key: string) => string;
  integer: (key: string, max: bigint, fallback?: bigint) => bigint;
  amount: (key: string) => bigint;
  hex: (key: string) => Uint8Array;
  nested: (key: string) => FieldReader;
  reportUnknownFields: () => void;
};

/**
 * Reads the fields of a JSON object like Go's `encoding/json` in the exchange-tool CLI: keys match
 * case-insensitively and a missing or null field is the zero value. Unlike the CLI, an unknown
 * field is reported instead of silently dropped. Duplicate keys are refused before this runs.
 */
function fieldReader(
  object: JsonObject,
  path: string,
  report: Report,
  exactIntegers: boolean,
): FieldReader {
  const entries = new Map(
    Object.entries(object).map(([key, value]) => [foldKey(key), { key, value }]),
  );
  const nameOf = (key: string) => `"${path}${key}"`;

  const take = (key: string): unknown => {
    const entry = entries.get(foldKey(key));
    entries.delete(foldKey(key));
    return entry?.value ?? undefined;
  };

  const string = (key: string): string => {
    const value = take(key);
    if (value === undefined) return "";
    if (typeof value === "string") return value;
    report.errors.push(`${nameOf(key)} must be a string.`);
    return "";
  };

  const integer = (key: string, max: bigint, fallback = 0n): bigint => {
    const value = take(key);
    if (value === undefined) return fallback;
    // Without the source text, numbers are only exact up to 2^53 - 1.
    const exact =
      typeof value === "number" && Number.isSafeInteger(value) && value >= 0
        ? BigInt(value)
        : value;
    if (typeof exact === "bigint" && exact <= max) return exact;
    if (typeof exact === "bigint") {
      report.errors.push(`${nameOf(key)} must be at most ${max}.`);
    } else if (
      !exactIntegers &&
      typeof value === "number" &&
      Number.isInteger(value) &&
      value > 0
    ) {
      report.errors.push(
        `${nameOf(key)} is above ${Number.MAX_SAFE_INTEGER}, which this browser cannot read exactly: use a current version of Chrome, Firefox or Safari.`,
      );
    } else {
      report.errors.push(
        `${nameOf(key)} must be a non-negative integer, written as digits only (no quotes, decimal point or exponent).`,
      );
    }
    return fallback;
  };

  const amount = (key: string): bigint => {
    const value = integer(key, AMOUNT_MAX);
    if (value > UINT64_MAX) {
      report.warnings.push(
        `${nameOf(key)} is above uint64: the exchange-tool CLI cannot generate this amount.`,
      );
    }
    return value;
  };

  const hex = (key: string): Uint8Array => {
    const bytes = parseHex(string(key));
    if (bytes) return bytes;
    report.errors.push(
      `${nameOf(key)} must be hexadecimal with an even number of characters and no 0x prefix.`,
    );
    return new Uint8Array();
  };

  const nested = (key: string): FieldReader => {
    const value = take(key);
    if (value !== undefined && !isJsonObject(value)) {
      report.errors.push(`${nameOf(key)} must be an object.`);
    }
    return fieldReader(isJsonObject(value) ? value : {}, `${path}${key}.`, report, exactIntegers);
  };

  const reportUnknownFields = () => {
    for (const { key } of entries.values()) {
      report.warnings.push(`Unknown field ${nameOf(key)} is ignored.`);
    }
  };

  return { string, integer, amount, hex, nested, reportUnknownFields };
}

// Fields are written in field-number order, like Go's protobuf encoder.

/** `NewTransactionResponse`, with the nonce in `device_transaction_id_ng`. */
const encodeSwap = (read: FieldReader): Uint8Array =>
  concatBytes(
    stringField(1, read.string("payinAddress")),
    stringField(2, read.string("payinExtraId")),
    stringField(3, read.string("refundAddress")),
    stringField(4, read.string("refundExtraId")),
    stringField(5, read.string("payoutAddress")),
    stringField(6, read.string("payoutExtraId")),
    stringField(7, read.string("currencyFrom")),
    stringField(8, read.string("currencyTo")),
    bytesField(9, bigIntToBytes(read.amount("amountToProvider"))),
    bytesField(10, bigIntToBytes(read.amount("amountToWallet"))),
    bytesField(12, read.hex("nonce")),
  );

/** `UDecimal`. The CLI writes the coefficient as a uint64 on 8 bytes, even for 0. */
function encodeOutAmount(read: FieldReader, report: Report): Uint8Array {
  const coefficient = read.integer("coefficient", UINT64_MAX);
  const exponent = read.integer("exponent", UINT32_MAX, CLI_EXPONENT);
  read.reportUnknownFields();
  if (exponent !== CLI_EXPONENT) {
    report.warnings.push(
      `The exchange-tool CLI ignores "outAmount.exponent" and always writes ${CLI_EXPONENT}: its payload differs from this one.`,
    );
  }
  return concatBytes(
    bytesField(1, bigIntToFixedBytes(coefficient, UINT64_BYTES)),
    uint32Field(2, Number(exponent)),
  );
}

/** `NewSellResponse`. */
const encodeSell = (read: FieldReader, report: Report): Uint8Array =>
  concatBytes(
    stringField(1, read.string("traderEmail")),
    stringField(2, read.string("inCurrency")),
    bytesField(3, bigIntToBytes(read.amount("inAmount"))),
    stringField(4, read.string("inAddress")),
    stringField(5, read.string("outCurrency")),
    messageField(6, encodeOutAmount(read.nested("outAmount"), report)),
    bytesField(7, read.hex("nonce")),
    stringField(8, read.string("inExtraId")),
  );

export type PayloadEncoding = { bytes: Uint8Array | null; errors: string[]; warnings: string[] };

const failedEncoding = (error: string): PayloadEncoding => ({
  bytes: null,
  errors: [error],
  warnings: [],
});

/**
 * Encodes the JSON input of `exchange-tool generate swap|sell` as protobuf. For an input the CLI
 * accepts, the bytes are the ones the CLI writes, except for an `outAmount.exponent` other than 2.
 */
export function encodePayloadJson(type: GenerateType, json: string): PayloadEncoding {
  let parsed: ReturnType<typeof parseJson>;
  try {
    parsed = parseJson(json);
  } catch (error) {
    return failedEncoding(
      `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!isJsonObject(parsed.value)) return failedEncoding("The payload must be a JSON object.");
  const duplicates = duplicateKeysOf(json);
  if (duplicates.length > 0) {
    return {
      bytes: null,
      errors: duplicates.map(
        key =>
          `"${key}" occurs more than once (keys match without regard to case): the exchange-tool CLI applies every occurrence, so keep only one.`,
      ),
      warnings: [],
    };
  }

  const report: Report = { errors: [], warnings: [] };
  const read = fieldReader(parsed.value, "", report, parsed.exactIntegers);
  const bytes = type === "sell" ? encodeSell(read, report) : encodeSwap(read);
  read.reportUnknownFields();

  return { bytes: report.errors.length > 0 ? null : bytes, ...report };
}

export type GeneratedPayload = {
  /** base64url with padding, the "Result payload base64" of the CLI */
  payload: string;
  /** base64url with padding of the 64-byte r||s, the "Result signature base64" of the CLI */
  signature: string;
  publicKey: Uint8Array;
};

export function generatePayload(
  bytes: Uint8Array,
  key: SigningKey,
  format: SignFormat,
): GeneratedPayload {
  const payload = toPaddedBase64Url(bytes);
  return {
    payload,
    signature: toPaddedBase64Url(signPayload(payload, key, format)),
    publicKey: publicKeyOf(key.scalar, key.curve),
  };
}

/** Based on the sample files of the exchange-tool CLI. The debug Exchange app always returns this nonce. */
export const SAMPLE_PAYLOADS: Record<GenerateType, string> = {
  swap: `{
  "payinAddress": "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq",
  "refundAddress": "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf4teq",
  "payoutAddress": "0xb794f5ea0ba39494ce839613fffba74279579268",
  "currencyFrom": "BTC",
  "currencyTo": "BAT",
  "amountToProvider": 1150,
  "amountToWallet": 6000000000000,
  "nonce": "350aea0c97f747f1d0f760814614a47523801b1aeb7d0bcbbaa2a4f46bf8184b"
}`,
  sell: `{
  "traderEmail": "trader@example.com",
  "inCurrency": "BTC",
  "inAmount": 1150,
  "inAddress": "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf4teq",
  "outCurrency": "EUR",
  "outAmount": {
    "coefficient": 1234,
    "exponent": 2
  },
  "nonce": "350aea0c97f747f1d0f760814614a47523801b1aeb7d0bcbbaa2a4f46bf8184b"
}`,
};

export function pendingReasonOf({
  json,
  pem,
  hasPayloadErrors,
  keyError,
}: {
  json: string;
  pem: string;
  hasPayloadErrors: boolean;
  keyError: string | null;
}): string | null {
  if (!json) return "Enter the payload as JSON, or load the sample.";
  if (hasPayloadErrors) return "Fix the payload to generate it.";
  if (!pem) return "Paste the private key to sign the payload.";
  if (keyError) return "Fix the private key to sign the payload.";
  return null;
}
