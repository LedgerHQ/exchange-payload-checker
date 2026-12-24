import { cascadeDecodeBase64, isStandardBase64, type Base64Format } from "../core/base64";
import { bytesToHex } from "../core/bytes";
import { goJsonString } from "../core/goJson";
import {
  allBytes,
  lastBytes,
  lastVarint,
  mergedMessage,
  readFields,
  type WireFields,
} from "../core/protobuf";

export type ReadType = "swap" | "sell" | "fund";

const UINT64_MAX = 2n ** 64n - 1n;
const NONCE_BYTES = 32;
/** `exchange-tool read -e sell` also reads a payload without a nonce. */
const CLI_SELL_NONCE_BYTES = new Set([0, NONCE_BYTES]);
/** `exchange-tool read -e swap` also reads the 5-byte nonce of an older format. */
const CLI_SWAP_NONCE_BYTES = new Set([5, NONCE_BYTES]);
/** The coefficient sizes `exchange-tool read` accepts. */
const CLI_COEFFICIENT_BYTES = new Set([2, 4, 8]);

class InvalidText extends Error {}

// Go keeps a leading byte order mark in a string, so the decoder must not drop it.
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** Text the CLI could print: Go refuses a payload in which any value of a text field is not UTF-8. */
function decodeText(values: Uint8Array[]): string {
  try {
    return values.map(value => utf8.decode(value)).at(-1) ?? "";
  } catch {
    throw new InvalidText();
  }
}

type Reader = {
  text: (fieldNumber: number) => string;
  amount: (fieldNumber: number, name: string) => bigint;
  nonce: (fieldNumber: number, cliSizes?: ReadonlySet<number>) => string;
  warnings: string[];
};

const toBigInt = (bytes: Uint8Array) =>
  bytes.length === 0 ? 0n : BigInt(`0x${bytesToHex(bytes)}`);

function readerOf(fields: WireFields, warnings: string[]): Reader {
  return {
    warnings,
    text: fieldNumber => goJsonString(decodeText(allBytes(fields, fieldNumber))),
    amount: (fieldNumber, name) => {
      const value = toBigInt(lastBytes(fields, fieldNumber));
      if (value > UINT64_MAX) {
        warnings.push(
          `"${name}" is above uint64: the exchange-tool CLI prints it truncated to 64 bits.`,
        );
      }
      return value;
    },
    nonce: (fieldNumber, cliSizes = new Set([NONCE_BYTES])) => {
      const nonce = lastBytes(fields, fieldNumber);
      if (!cliSizes.has(nonce.length)) {
        warnings.push(
          `The nonce is ${nonce.length} bytes instead of ${NONCE_BYTES}: the exchange-tool CLI refuses to read this payload.`,
        );
      } else if (nonce.length !== NONCE_BYTES) {
        warnings.push(
          `The nonce is ${nonce.length} bytes: the exchange-tool CLI reads it, but Ledger Live and the Exchange app need ${NONCE_BYTES}.`,
        );
      }
      return `"${bytesToHex(nonce)}"`;
    },
  };
}

// Each JSON has the fields of the CLI in its order, whether or not the payload sets them.

/** `NewTransactionResponse`, with the nonce of `device_transaction_id_ng`. */
function swapJson(fields: WireFields, read: Reader): string {
  // Not shown, but Go still refuses the payload when this text field is not UTF-8.
  decodeText(allBytes(fields, 11));
  if (lastBytes(fields, 11).length > 0 && lastBytes(fields, 12).length === 0) {
    read.warnings.push(
      'This payload has a legacy nonce ("device_transaction_id"), which is not shown here: use the Check tool for a legacy Swap payload.',
    );
  }
  return `{"payinAddress":${read.text(1)},"payinExtraId":${read.text(2)},"refundAddress":${read.text(3)},"refundExtraId":${read.text(4)},"payoutAddress":${read.text(5)},"payoutExtraId":${read.text(6)},"currencyFrom":${read.text(7)},"currencyTo":${read.text(8)},"amountToProvider":${read.amount(9, "amountToProvider")},"amountToWallet":${read.amount(10, "amountToWallet")},"nonce":${read.nonce(12, CLI_SWAP_NONCE_BYTES)}}`;
}

/** `UDecimal` */
function outAmountJson(message: Uint8Array | null, warnings: string[]): string | null {
  const fields = readFields(message ?? new Uint8Array());
  if (!fields) return null;
  const coefficient = lastBytes(fields, 1);
  if (!message) {
    warnings.push('The payload has no "out_amount": the exchange-tool CLI cannot read it.');
  } else if (!CLI_COEFFICIENT_BYTES.has(coefficient.length)) {
    warnings.push(
      `The coefficient of "out_amount" is ${coefficient.length} bytes: the exchange-tool CLI only reads 2, 4 or 8.`,
    );
  }
  return `{"coefficient":${toBigInt(coefficient)},"exponent":${BigInt.asUintN(32, lastVarint(fields, 2))}}`;
}

/** `NewSellResponse` */
function sellJson(fields: WireFields, read: Reader): string | null {
  const outAmount = outAmountJson(mergedMessage(fields, 6), read.warnings);
  return (
    outAmount &&
    `{"traderEmail":${read.text(1)},"inCurrency":${read.text(2)},"inAmount":${read.amount(3, "inAmount")},"inAddress":${read.text(4)},"outCurrency":${read.text(5)},"outAmount":${outAmount},"nonce":${read.nonce(7, CLI_SELL_NONCE_BYTES)},"inExtraId":${read.text(8)}}`
  );
}

/** `NewFundResponse` */
const fundJson = (_fields: WireFields, read: Reader): string =>
  `{"userId":${read.text(1)},"accountName":${read.text(2)},"inCurrency":${read.text(3)},"inAmount":${read.amount(4, "inAmount")},"inAddress":${read.text(5)},"inExtraId":${read.text(7)},"nonce":${read.nonce(6)}}`;

const JSON_BUILDERS: Record<ReadType, (fields: WireFields, read: Reader) => string | null> = {
  swap: swapJson,
  sell: sellJson,
  fund: fundJson,
};

export type ReadResult =
  | { json: string; format: Base64Format; warnings: string[]; error?: undefined }
  | { json?: undefined; error: string };

const NOT_PROTOBUF =
  "The payload is base64 but not a complete protobuf message: it may be cut short, have extra bytes at the end, or be in another format.";
const NOT_OUT_AMOUNT = 'The "out_amount" field is not a valid message: check the exchange type.';

/**
 * Decodes a payload like `exchange-tool read -e swap|sell|fund`: for a payload the CLI reads, `json`
 * is the text the CLI prints and `format` the encoding it reports.
 */
export function readPayload(type: ReadType, payload: string): ReadResult {
  const decoded = cascadeDecodeBase64(payload);
  if (!decoded) return { error: "The payload is not base64url or base64." };
  const fields = readFields(decoded.bytes);
  if (!fields) return { error: NOT_PROTOBUF };

  const warnings = isStandardBase64(decoded.format)
    ? ["This payload is encoded in standard base64, not in the required base64url."]
    : [];
  try {
    const json = JSON_BUILDERS[type](fields, readerOf(fields, warnings));
    return json ? { json, format: decoded.format, warnings } : { error: NOT_OUT_AMOUNT };
  } catch (error) {
    if (error instanceof InvalidText)
      return { error: "A text field of the payload is not UTF-8: check the exchange type." };
    throw error;
  }
}
