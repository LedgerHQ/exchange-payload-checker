/** Key files are a few hundred bytes. A larger file is not a key and would freeze the text field. */
export const MAX_KEY_FILE_BYTES = 64 * 1024;

/** The text of a key file, UTF-8 or, as Windows PowerShell writes it, UTF-16 with a byte order mark. */
export async function readKeyFile(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let encoding = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = "utf-16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = "utf-16be";
  return new TextDecoder(encoding).decode(bytes);
}
