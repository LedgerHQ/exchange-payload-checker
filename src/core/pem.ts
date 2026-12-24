import { parseBase64 } from "./bytes";

export type PemBlock = { label: string; body: string };

const PEM_BLOCK_PATTERN = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;

export const readPemBlocks = (text: string): PemBlock[] =>
  Array.from(text.matchAll(PEM_BLOCK_PATTERN), ([, label, body]) => ({
    label: label ?? "",
    body: body ?? "",
  }));

export const looksLikePem = (text: string) => text.includes("-----BEGIN");

/** The DER bytes of a block, or null when its body is not base64. */
export const pemBlockBytes = ({ body }: PemBlock): Uint8Array | null =>
  parseBase64(body.replace(/\s+/g, ""));
