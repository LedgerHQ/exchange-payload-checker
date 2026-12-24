import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Curve } from "../src/core/curves";
import { keyToHex } from "../src/hex/logic";
import { cliHex, privateKeyPath, publicKeyPath } from "./cli";

const CURVES: Curve[] = ["secp256k1", "secp256r1"];

describe("hex", () => {
  it.each(CURVES)("prints the hex value of the CLI for the %s sample keys", curve => {
    const pathOf = { private: privateKeyPath, public: publicKeyPath };

    for (const keyType of ["private", "public"] as const) {
      expect(keyToHex(readFileSync(pathOf[keyType](curve), "utf8"), curve, keyType)).toEqual({
        value: cliHex(curve, keyType),
      });
    }
  });
});
