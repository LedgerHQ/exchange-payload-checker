export const DER_INTEGER = 0x02;
export const DER_BIT_STRING = 0x03;
export const DER_OCTET_STRING = 0x04;
export const DER_OID = 0x06;
export const DER_SEQUENCE = 0x30;
/** `[n] EXPLICIT`, a constructed context-specific tag. */
export const derExplicitTag = (n: number) => 0xa0 | n;

export type DerNode = { tag: number; content: Uint8Array };

function readLength(bytes: Uint8Array, offset: number): { length: number; next: number } | null {
  const first = bytes[offset];
  if (first === undefined) return null;
  if (first < 0x80) return { length: first, next: offset + 1 };

  const lengthBytes = first & 0x7f;
  // 0 is the indefinite form, which DER forbids. Keys never need more than 2 length bytes.
  if (lengthBytes === 0 || lengthBytes > 2 || offset + 1 + lengthBytes > bytes.length) return null;
  let length = 0;
  for (let i = 1; i <= lengthBytes; i++) length = (length << 8) | bytes[offset + i]!;
  return { length, next: offset + 1 + lengthBytes };
}

/** Reads the DER values laid end to end in `bytes`, or null when they are malformed. */
export function readDerNodes(bytes: Uint8Array): DerNode[] | null {
  const nodes: DerNode[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    const tag = bytes[offset]!;
    const header = readLength(bytes, offset + 1);
    if (!header) return null;
    const end = header.next + header.length;
    if (end > bytes.length) return null;
    nodes.push({ tag, content: bytes.subarray(header.next, end) });
    offset = end;
  }
  return nodes;
}

/** The children of the single SEQUENCE that `bytes` holds. */
export function readDerSequence(bytes: Uint8Array): DerNode[] | null {
  const nodes = readDerNodes(bytes);
  const [sequence] = nodes ?? [];
  if (nodes?.length !== 1 || sequence?.tag !== DER_SEQUENCE) return null;
  return readDerNodes(sequence.content);
}
