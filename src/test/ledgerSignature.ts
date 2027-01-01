import { secp256k1 } from "@noble/curves/secp256k1";
import { sha256 } from "@noble/hashes/sha2";
import { hexToBytes } from "@noble/hashes/utils";
import { LEDGER_TEST_PUBLIC_KEY } from "../core/ledgerTestKey";

/** Whether the DER signature in hex is the one of the Ledger test key over the message in hex. */
export const isSignedByLedgerTestKey = (signature: string, message: string): boolean =>
  secp256k1.verify(hexToBytes(signature), sha256(hexToBytes(message)), LEDGER_TEST_PUBLIC_KEY, {
    prehash: false,
    lowS: false,
    format: "der",
  });
