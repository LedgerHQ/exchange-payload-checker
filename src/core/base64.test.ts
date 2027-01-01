import { describe, expect, it } from "vitest";
import { cascadeDecodeBase64 } from "./base64";

describe("cascadeDecodeBase64", () => {
  it.each([
    ["-_8", "RawUrl", [0xfb, 0xff]],
    ["-_8=", "Url", [0xfb, 0xff]],
    ["+/8", "RawStd", [0xfb, 0xff]],
    ["+/8=", "Std", [0xfb, 0xff]],
    ["AQID", "RawUrl", [1, 2, 3]],
    ["AQ==", "Url", [1]],
    ["AQ", "RawUrl", [1]],
    ["", "RawUrl", []],
  ] as const)("decodes %j as %s", (text, format, bytes) => {
    expect(cascadeDecodeBase64(text)).toEqual({ format, bytes: Uint8Array.from(bytes) });
  });

  it("skips line breaks, like Go", () => {
    expect(cascadeDecodeBase64("AQ\r\nID\n")?.bytes).toEqual(Uint8Array.of(1, 2, 3));
  });

  it.each(["A", "AQ=", "A===", "AQ==AQ==", "AQ ID", "-+8", "AQI*"])("rejects %j", text => {
    expect(cascadeDecodeBase64(text)).toBeNull();
  });
});
