import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CURVE_FLAGS, type Curve } from "../src/core/curves";
import type { SignFormat } from "../src/core/sign";
import type { Base64Format } from "../src/core/base64";
import type { GenerateType } from "../src/generate/logic";
import type { ReadType } from "../src/read/logic";

const toolDir = process.env.EXCHANGE_TOOL_DIR;
if (!toolDir) {
  throw new Error(
    "Set EXCHANGE_TOOL_DIR to a LedgerHQ/exchange-tool checkout with the CLI built at go/exchange-tool (see README).",
  );
}

const BINARY = join(toolDir, "go", "exchange-tool");
const SAMPLES = join(toolDir, "samples");
const workDir = mkdtempSync(join(tmpdir(), "exchange-tool-conformance-"));

// The CLI logs to stderr and prints its results to stdout.
const run = (...args: string[]) =>
  execFileSync(BINARY, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** `run` that also returns what the CLI logs: `sign` and `cal` log the message they sign. */
function runWithLogs(...args: string[]): { output: string; logs: string } {
  const { status, stdout, stderr } = spawnSync(BINARY, args, { encoding: "utf8" });
  if (status !== 0) throw new Error(`exchange-tool ${args.join(" ")} failed:\n${stderr}`);
  return { output: stdout, logs: stderr };
}

export const samplePath = (name: string) => join(SAMPLES, name);
export const readSample = (name: string) => readFileSync(samplePath(name), "utf8");

export const privateKeyPath = (curve: Curve) => samplePath(`sample-priv-key-${curve}.pem`);
export const publicKeyPath = (curve: Curve) => samplePath(`sample-pub-key-${curve}.pem`);

let fileCount = 0;
export function writeJson(json: string): string {
  const path = join(workDir, `payload-${fileCount++}.json`);
  writeFileSync(path, json);
  return path;
}

const GENERATE_OUTPUT_PATTERN =
  /--> Result payload base64:\n (\S*)\n--> Result signature base64:\n (\S*)\n/;

export function cliGenerate(
  type: GenerateType,
  curve: Curve,
  format: SignFormat,
  jsonPath: string,
): { payload: string; signature: string } {
  const output = run(
    "generate",
    type,
    "-c",
    CURVE_FLAGS[curve],
    "-p",
    privateKeyPath(curve),
    "-f",
    format,
    jsonPath,
  );
  const [, payload, signature] = GENERATE_OUTPUT_PATTERN.exec(output) ?? [];
  if (payload === undefined || signature === undefined) {
    throw new Error(`Unexpected "generate" output:\n${output}`);
  }
  return { payload, signature };
}

/** Whether `exchange-tool check` accepts the signature. It exits with an error on a malformed one. */
export const cliCheck = (curve: Curve, format: SignFormat, payload: string, signature: string) =>
  run(
    "check",
    "-c",
    CURVE_FLAGS[curve],
    "-p",
    publicKeyPath(curve),
    "-f",
    format,
    // A base64url value can start with "-".
    "--",
    payload,
    signature,
  ).includes("--> Payload is CORRECTLY signed");

export function cliHex(curve: Curve, keyType: "private" | "public"): string {
  const path = keyType === "private" ? privateKeyPath(curve) : publicKeyPath(curve);
  const output = run("hex", "-c", CURVE_FLAGS[curve], "-t", keyType, path);
  const [, hex] = /--> Hex value: (\S+)\n/.exec(output) ?? [];
  if (hex === undefined) throw new Error(`Unexpected "hex" output:\n${output}`);
  return hex;
}

const READ_OUTPUT_PATTERN = /--> Info \(encoded format: (\w*) \)\n (.*)\n$/s;

/** The JSON and encoding `exchange-tool read` prints, or null when it refuses the payload. */
export function cliRead(
  type: ReadType,
  payload: string,
): { format: Base64Format; json: string } | null {
  let output: string;
  try {
    output = run("read", "-e", type, "--", payload);
  } catch {
    return null;
  }
  const [, format, json] = READ_OUTPUT_PATTERN.exec(output) ?? [];
  if (format === undefined || json === undefined) {
    throw new Error(`Unexpected "read" output:\n${output}`);
  }
  return { format: format as Base64Format, json };
}

const SIGNED_MESSAGE_PATTERN = /APDU to sign: ([0-9a-f]*)\n/;

function match(pattern: RegExp, text: string, command: string): string {
  const [, value] = pattern.exec(text) ?? [];
  if (value === undefined) throw new Error(`Unexpected "${command}" output:\n${text}`);
  return value;
}

export type CliProvider = { curve: Curve; name: string };

// The long form of a flag takes a value that starts with "-".
const providerFlags = ({ curve, name }: CliProvider) => [
  "-c",
  CURVE_FLAGS[curve],
  `--name=${name}`,
];

/** The message `exchange-tool sign` signs and its DER signature, both in hex. */
export function cliSign(provider: CliProvider): { apdu: string; signature: string } {
  const { output, logs } = runWithLogs(
    "sign",
    ...providerFlags(provider),
    publicKeyPath(provider.curve),
  );
  return {
    apdu: match(SIGNED_MESSAGE_PATTERN, logs, "sign"),
    signature: match(/--> Signature value:\n (\S*)\n/, output, "sign"),
  };
}

export type CliCalProvider = CliProvider & { version: number; appName: string };

const calFlags = (provider: CliCalProvider) => [
  ...providerFlags(provider),
  "-p",
  publicKeyPath(provider.curve),
  "-v",
  String(provider.version),
  `--app-name=${provider.appName}`,
];

/** What `exchange-tool cal live` prints, with the message it signed. */
export function cliCalLive(provider: CliCalProvider): { json: string; apdu: string } {
  const { output, logs } = runWithLogs("cal", "live", ...calFlags(provider));
  return {
    json: match(/--> Ledger Live format:\n (.*)\n$/s, output, "cal live"),
    apdu: match(SIGNED_MESSAGE_PATTERN, logs, "cal live"),
  };
}

/** What `exchange-tool cal cal` prints. */
export const cliCalCal = (provider: CliCalProvider): string =>
  match(/--> CAL format:\n (.*)\n$/s, run("cal", "cal", ...calFlags(provider)), "cal cal");

/** What `exchange-tool cal coin` prints. */
export const cliCalCoin = (coin: {
  ticker: string;
  appName: string;
  magnitude: number;
  chainId: number;
}): string =>
  match(
    /--> CAL Coin format:\n (\S*)\n/,
    run(
      "cal",
      "coin",
      `--ticker=${coin.ticker}`,
      `--application=${coin.appName}`,
      "-m",
      String(coin.magnitude),
      "-c",
      String(coin.chainId),
    ),
    "cal coin",
  );
