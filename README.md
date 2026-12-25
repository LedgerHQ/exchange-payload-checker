# Exchange Payload Checker

A web page for Ledger exchange partners (CEX swap and sell providers), with six tools:

- **Check**: paste a payload, its signature and your public key to see, without a Ledger device, whether Ledger Live and the Exchange device app would accept them.
- **Generate**: write a Swap or Sell payload as JSON and sign it with a test key, like `exchange-tool generate`.
- **Read**: decode a Swap, Sell or Fund payload to JSON, like `exchange-tool read`.
- **Hex**: convert a PEM key to hex, like `exchange-tool hex`.
- **Sign**: sign a provider name and public key with the Ledger test key, like `exchange-tool sign`.
- **CAL**: write the CAL entry of a test provider or coin, like `exchange-tool cal`.

It replaces the Exchange Payload Checker page of the `web-tools` app in the [ledger-live](https://github.com/LedgerHQ/ledger-live) monorepo.

## What it checks

- **Swap NG**: base64url `NewTransactionResponse`, signature over `"." + payload`.
- **Swap legacy**: hex `NewTransactionResponse`, signature over the raw protobuf bytes.
- **Sell NG**: base64url `NewSellResponse`, signature over `"." + payload`.

For each payload it checks the encoding, the protobuf fields, the size limits, the nonce, the signature against the partner public key and, if you enter them, the values you expect (currencies, amounts, addresses, nonce). It shows the decoded fields and explains each issue found.

In Auto mode, the swap format comes from the CAL version of the selected provider, or from the payload itself when you use a custom key. If the payload looks like another transaction type or format, the page suggests switching.

Out of scope: DEX swaps (no signed partner payload), Buy, Fund and legacy Sell (CAL version 1). The device still checks the fees, address ownership and coin app, which this page cannot check.

## What it generates

The Generate tool is the web version of `exchange-tool generate swap|sell` from [LedgerHQ/exchange-tool](https://github.com/LedgerHQ/exchange-tool). It takes the same JSON input, an EC private key in PEM (secp256k1 or secp256r1) and the sign format (`jwt` or `raw`), and shows the same two results: the base64url payload and the base64url signature. It then runs the Check tool on the result.

For an input the CLI accepts, the payload is byte for byte the one the CLI prints. The differences are deliberate:

- **Signature**: the CLI signs with a random nonce, so no two signatures are equal. This page signs deterministically (RFC 6979). Both verify with the same public key, in both tools.
- **Signature length**: the CLI drops the leading zero bytes of r and s, so about 1 signature in 128 is shorter than 64 bytes and its own `check` rejects it. This page always writes 64 bytes, and re-signs when r or s would start with a zero byte, which some firmware rejects.
- **`outAmount.exponent`**: the CLI ignores it and always writes 2. This page writes the given exponent, 2 when there is none, and warns when it is not 2.
- **Amounts**: the CLI is limited to uint64. This page accepts up to 16 bytes, the limit of the Exchange app, and warns above uint64.
- **Invalid input**: the CLI silently drops an unknown field and cuts the nonce at its first invalid character. This page warns about the first and rejects the second.
- **Repeated fields**: the CLI matches field names without regard to case and applies every occurrence, so `"payinAddress"` followed by `"PayinAddress"` keeps the last one. This page refuses a field that occurs more than once.
- **Numbers**: amounts and the exponent must be written as digits only. Like the CLI, this page refuses `1e3`, `1.0` and `-1`. An amount above 9007199254740991 needs a current browser (Chrome, Firefox or Safari), which this page tells you if it cannot read the number exactly.
- **Other input the CLI reads**: a top-level `null` and field names that match only with Unicode case folding other than `ſ` (for example `K` for `k`). This page refuses the first and warns that the second is an unknown field.

## What it reads

The Read tool is the web version of `exchange-tool read -e swap|sell|fund`. It needs no key and no signature. For a payload the CLI reads, it shows the same two results: the encoding the CLI reports (`RawUrl`, `Url`, `RawStd` or `Std`) and the same JSON text.

Where the CLI stops with an error, this page still shows the fields and warns: a nonce that is not 32 bytes, a Sell coefficient that is not 2, 4 or 8 bytes, a Sell payload without `out_amount`. It also warns about what Ledger Live refuses but the CLI reads: standard base64 instead of base64url, and a nonce of 5 bytes (Swap) or 0 bytes (Sell). An amount above uint64 is shown exactly, where the CLI cuts it to 64 bits.

Like the CLI, it skips unknown fields, groups and fixed-width fields. For a malformed protobuf it differs:

- **Cut short or extra bytes**: the CLI prints the fields it decoded before the error. This page refuses the payload.
- **Repeated field**: this page shows the last occurrence, like the Exchange app, and refuses the payload if any occurrence of a text field is not UTF-8. The CLI stops decoding at the first invalid occurrence: it prints the fields decoded before it, or refuses the payload when the nonce comes after it.
- **Varint above 64 bits**: refused by this page. The CLI stops decoding there, like for invalid UTF-8.

Read only decodes. To know whether Ledger Live and the Exchange app accept a payload, use Check.

## What it converts

The Hex tool is the web version of `exchange-tool hex -t public|private`. It prints a public key as the 65-byte uncompressed point and a private key as its 32-byte scalar, like the CLI. It reads a public key in SPKI (`PUBLIC KEY`) and a private key in SEC1 (`EC PRIVATE KEY`) or PKCS#8 (`PRIVATE KEY`), and tells you when the key is on the other curve.

A compressed public key is printed as the 65-byte uncompressed point, the form the Exchange app needs: the CLI prints the 33 bytes as they are for secp256k1 and fails for secp256r1. A key that spells out its curve parameters instead of naming the curve is refused: convert it with `openssl ec -param_enc named_curve`.

## What it signs for a test provider

The Sign and CAL tools are the web versions of `exchange-tool sign` and `exchange-tool cal cal|live|coin`. They sign with the Ledger test key, the one the CLI uses. This key is public test material: only an Exchange app built for tests and Ledger Live with a test provider accept it, a production device does not.

- **Sign** takes a provider name, a curve and a public key: PEM, or hex as the 65-byte uncompressed key (a compressed key in hex does not say its curve, so it is refused). It shows the signed message, which the CLI logs as "APDU to sign", and its DER signature. Like the CLI, it signs in version 2, with the code of the curve.
- **CAL, provider** also takes the signature version (1 or 2) and the application name (`swap` by default). It shows the "Ledger Live format" of `cal live` and the "CAL format" of `cal cal`, with the same text as the CLI.
- **CAL, coin** takes a ticker, the coin app name, a magnitude and a chain ID. It shows the "CAL Coin format" of `cal coin`, and its signature, which the CLI computes but does not print.

The signed message and the JSON are the ones the CLI writes. The differences are deliberate:

- **Signature**: deterministic (RFC 6979) and with a low S, where the CLI signs with a random nonce. Both verify with the Ledger test key.
- **Provider name**: this page warns when the name is not 3 to 15 bytes, the limits of the Exchange app, and refuses a name above 255 bytes, whose length does not fit in the signed message.
- **Chain ID**: the CLI cuts it to 16 bits. This page writes it whole on 8 bytes, and warns above 16 bits.
- **Magnitude**: the CLI cuts it to 1 byte. This page refuses a magnitude above 255.
- **Numbers**: the magnitude and the chain ID are read as decimal. The CLI also reads `0x89` as hex, `010` as octal and `1_000` as 1000. This page refuses those, and a leading 0, so that no value is read differently.
- **Public key**: a compressed PEM key is signed as the 65-byte uncompressed point, the form the Exchange app needs. The CLI signs the 33 bytes for secp256k1 and fails for secp256r1. A PEM key on the other curve than the selected one is refused, where the CLI signs it with the wrong curve code.
- **Lengths**: a ticker, an application name or a sub-configuration above 255 bytes is refused, where the CLI writes a length that does not fit in 1 byte.

The page also warns about what the device would refuse, though the CLI writes it without a word:

- a provider name that is not ASCII, because Ledger Live sends the name as ASCII and the signature would not verify;
- a ticker outside 1 to 9 bytes, an application name outside 3 to 32 bytes, a sub-configuration above 64 bytes;
- in version 1, a swap key that is not on secp256k1, or a sell or fund key that is not on secp256r1;
- for the Ethereum app, a coin without a chain ID, and the fees asset that version 1.24.0 also needs and that neither the CLI nor this page writes;
- white space at the start or end of a name, ticker or application name.

## Privacy

Everything runs in your browser. The payload, signature, public key and private key are never sent anywhere, logged, stored or put in the URL. The fields are in a form with autocomplete off, so the browser does not keep them in its history, and the page asks browsers not to offer translation, which would send the text to a translation service. The URL only holds the name of the open tool (`#check`, `#generate`, `#read`, `#hex`, `#sign`, `#cal`). Switching to another tool clears the fields of the one you leave, so a key does not stay in the page longer than needed. The page only fetches the public partner keys from the Ledger CAL API: `https://crypto-assets-service.api.ledger.com/v1/partners?service_name=<swap|sell>&env=<prod|test>`. The built page has a Content Security Policy that allows no other connection and no script but its own.

Sign with a key made for tests. The key of a production integration belongs in the key storage of your backend, not in a browser.

The provider list comes from CAL: it shows every partner with a key for the selected service and environment. Choose the CAL environment for both Swap and Sell: Production, or Test for partners still in integration. To check a key that is not in CAL yet, use Custom key.

## Run locally

Requires Node 24 (see `.nvmrc`) and pnpm 10.

```sh
pnpm install
pnpm dev        # http://localhost:5173/exchange-payload-checker/
pnpm test
pnpm lint
pnpm format:check
pnpm typecheck
pnpm build      # outputs dist/
pnpm preview
```

## Conformance with the exchange-tool CLI

`pnpm test:conformance` runs the Go CLI and compares it with this page: same payload as `exchange-tool generate` for the sample files, edge cases and 300 random inputs, signatures from this page accepted by `exchange-tool check`, signatures from the CLI accepted here, same text as `exchange-tool read` for 300 random payloads in the four base64 encodings, payloads cut short refused or read like the CLI, same key values as `exchange-tool hex`, same signed message as `exchange-tool sign`, same text as `exchange-tool cal` for 64 providers and 64 coins, with the signatures of both sides verified with the Ledger test key. CI runs it against the commit pinned as `EXCHANGE_TOOL_REF` in `.github/workflows/ci.yml`. Requires Go.

```sh
git clone https://github.com/LedgerHQ/exchange-tool ../exchange-tool
git -C ../exchange-tool checkout e00cb64612244afc0348d0357343d471fa4f376f  # EXCHANGE_TOOL_REF
(cd ../exchange-tool/go && go build -o exchange-tool .)
EXCHANGE_TOOL_DIR="$PWD/../exchange-tool" pnpm test:conformance
```

## Deployment

`.github/workflows/deploy.yml` builds the site and deploys `dist/` to GitHub Pages on every push to `main`. Vite uses `base: "/exchange-payload-checker/"` to match the Pages URL, also for `pnpm dev` and `pnpm preview`. `.github/workflows/ci.yml` runs lint, format check, typecheck, tests, build and the conformance tests on pull requests and on `main`.

## Related projects

- [`@ledgerhq/hw-app-exchange`](https://www.npmjs.com/package/@ledgerhq/hw-app-exchange) provides the checks (`checkSwapPayload`, `checkSellPayload`, `swapPayloadFormatOf`). They mirror what Ledger Live and the Exchange app do, so this page follows them when the package is updated.
- [LedgerHQ/exchange-tool](https://github.com/LedgerHQ/exchange-tool) is a Go CLI to generate, sign, check and read swap and sell payloads. The Generate, Read, Hex, Sign and CAL tools follow its `generate`, `read`, `hex`, `sign` and `cal` commands. Its `check` command has no web version: the Check tool applies the rules of Ledger Live instead, and does not check a signature in the `raw` format.

## Checker package version

The version of `@ledgerhq/hw-app-exchange` with the checker is not published on npm. It comes from [LedgerHQ/ledger-live#23117](https://github.com/LedgerHQ/ledger-live/pull/23117), which was closed without being merged, so the tarball committed in `.local-deps/` is the source of the checks:

```json
"@ledgerhq/hw-app-exchange": "file:.local-deps/ledgerhq-hw-app-exchange-0.28.0.tgz",
```

To rebuild the tarball, check out the code of that PR in ledger-live (`git fetch origin pull/23117/head && git switch --detach FETCH_HEAD`), then:

```sh
pnpm --filter @ledgerhq/hw-app-exchange build
cd libs/ledgerjs/packages/hw-app-exchange
pnpm pack --pack-destination <this repo>/.local-deps
```

If the checker is published one day, switch to the published version, run `pnpm install` and delete `.local-deps/`:

```json
"@ledgerhq/hw-app-exchange": "<published version>",
```

## License

[Apache-2.0](./LICENSE)
