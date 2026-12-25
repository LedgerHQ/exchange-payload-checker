import { hexToBytes } from "@noble/hashes/utils";
import { publicKeyOf, type SigningKey } from "./privateKey";
import { signDer } from "./sign";

/**
 * The key that stands for Ledger in tests: the Exchange app built for tests and Ledger Live with a
 * test provider trust it, a production device does not. It is public test material, the
 * `LEDGER_FAKE_PRIVATE_KEY` of LedgerHQ/exchange-tool (go/crypto/ledger.go), not a secret.
 */
const LEDGER_TEST_KEY: SigningKey = {
  scalar: hexToBytes("b1ed47ef58f782e2bc4d5abe70ef66d9009c2957967017054470e0f3e10f5833"),
  curve: "secp256k1",
};

export const LEDGER_TEST_PUBLIC_KEY = publicKeyOf(LEDGER_TEST_KEY.scalar, LEDGER_TEST_KEY.curve);

/** Signs like Ledger signs a test partner or coin. */
export const signWithLedgerTestKey = (message: Uint8Array): Uint8Array =>
  signDer(message, LEDGER_TEST_KEY);
