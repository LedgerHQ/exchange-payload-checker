// The sample files of LedgerHQ/exchange-tool (samples/) and what its CLI prints for them.

export const CLI_NONCE = "350aea0c97f747f1d0f760814614a47523801b1aeb7d0bcbbaa2a4f46bf8184b";

/** `exchange-tool generate swap` on samples/swap-payload-example.json */
export const CLI_SWAP_PAYLOAD =
  "CipiYzFxYXIwc3Jycjd4Zmt2eTVsNjQzbHlkbnc5cmU1OWd0enp3ZjVtZHEaKmJjMXFhcjBzcnJyN3hma3Z5NWw2NDNseWRudzlyZTU5Z3R6endmNHRlcSoqMHhiNzk0ZjVlYTBiYTM5NDk0Y2U4Mzk2MTNmZmZiYTc0Mjc5NTc5MjY4OgNCVENCA0JBVEoCBH5SBgV0-95gAGIgNQrqDJf3R_HQ92CBRhSkdSOAGxrrfQvLuqKk9Gv4GEs=";
/** `exchange-tool read -e swap` on that payload */
export const CLI_SWAP_JSON = `{"payinAddress":"bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq","payinExtraId":"","refundAddress":"bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf4teq","refundExtraId":"","payoutAddress":"0xb794f5ea0ba39494ce839613fffba74279579268","payoutExtraId":"","currencyFrom":"BTC","currencyTo":"BAT","amountToProvider":1150,"amountToWallet":6000000000000,"nonce":"${CLI_NONCE}"}`;

/** `exchange-tool generate sell` on samples/sell-payload-example.json */
export const CLI_SELL_PAYLOAD =
  "CipiYzFxYXIwc3Jycjd4Zmt2eTVsNjQzbHlkbnc5cmU1OWd0enp3ZjVtZHESA0JUQxoCBH4iKmJjMXFhcjBzcnJyN3hma3Z5NWw2NDNseWRudzlyZTU5Z3R6endmNHRlcSoDRVVSMgwKCAAAAAAAAATSEAI6IDUK6gyX90fx0PdggUYUpHUjgBsa630Ly7qipPRr-BhL";
/** `exchange-tool read -e sell` on that payload */
export const CLI_SELL_JSON = `{"traderEmail":"bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq","inCurrency":"BTC","inAmount":1150,"inAddress":"bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf4teq","outCurrency":"EUR","outAmount":{"coefficient":1234,"exponent":2},"nonce":"${CLI_NONCE}","inExtraId":""}`;

/** samples/sample-pub-key-secp256k1.pem, with the value of `exchange-tool hex -t public` */
export const CLI_K1_PUBLIC_PEM = `-----BEGIN PUBLIC KEY-----
MFYwEAYHKoZIzj0CAQYFK4EEAAoDQgAEeNX6za4jBfSHldPOfZJE9QYNL4AJAdpX
RtH0F3ro17vmPzhw78DTavj5GWKBHh2Nnfkc47PqLNn1UMfUZfi3sw==
-----END PUBLIC KEY-----`;
export const CLI_K1_PUBLIC_HEX =
  "0478d5facdae2305f48795d3ce7d9244f5060d2f800901da5746d1f4177ae8d7bbe63f3870efc0d36af8f91962811e1d8d9df91ce3b3ea2cd9f550c7d465f8b7b3";

/** samples/sample-pub-key-secp256r1.pem, with the value of `exchange-tool hex -t public` */
export const CLI_R1_PUBLIC_PEM = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEfBPevbnhr6xagrvnjabcqYouWa+K
mj+CesuO0yXHmmxXSe/2XU40cL0pld73cfRUJsWOracifVNv7v+1j6ccJA==
-----END PUBLIC KEY-----`;
export const CLI_R1_PUBLIC_HEX =
  "047c13debdb9e1afac5a82bbe78da6dca98a2e59af8a9a3f827acb8ed325c79a6c5749eff65d4e3470bd2995def771f45426c58eada7227d536feeffb58fa71c24";
