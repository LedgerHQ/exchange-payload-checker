import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CLI_K1_PUBLIC_HEX, CLI_K1_PUBLIC_PEM } from "../test/cliSamples";
import { watchForLeaks } from "../test/privacy";
import { isSignedByLedgerTestKey } from "../test/ledgerSignature";
import { CalInfoGenerator } from ".";

const setup = () => {
  const user = userEvent.setup();
  render(<CalInfoGenerator />);
  return user;
};

const output = (name: string) => screen.getByRole("status", { name });

async function type(
  user: ReturnType<typeof userEvent.setup>,
  label: RegExp | string,
  value: string,
) {
  const input = screen.getByLabelText(label);
  await user.clear(input);
  await user.click(input);
  await user.paste(value);
}

const entry = (version: number, appName: string) =>
  `{"name":"SWAP_TEST","payloadSignatureComputedFormat":"jws","publicKey":{"curve":"secp256k1","data":"${CLI_K1_PUBLIC_HEX}"},"service":{"appVersion":${version},"name":"${appName}"}`;

describe("CalInfoGenerator", () => {
  it("writes the provider entry in both formats of the CLI", async () => {
    const user = setup();

    expect(screen.getByText("Enter the provider name and its public key.")).toBeInTheDocument();

    await type(user, "Provider name", "SWAP_TEST");
    await type(user, "Public key (PEM or hex)", CLI_K1_PUBLIC_PEM);

    const apdu = `09535741505f5445535400${CLI_K1_PUBLIC_HEX}`;
    const signature = output("Signature").textContent;
    expect(output("APDU")).toHaveTextContent(apdu);
    expect(isSignedByLedgerTestKey(signature, apdu)).toBe(true);
    expect(output("Ledger Live format").textContent).toBe(
      `${entry(2, "swap")},"signature":"${signature}"}`,
    );
    expect(JSON.parse(output("CAL format").textContent)).toEqual(
      JSON.parse(`${entry(2, "swap")}}`),
    );
    expect(output("CAL format").textContent).toContain('\n\t"name": "SWAP_TEST",\n');
  });

  it("follows the version and the application name", async () => {
    const user = setup();

    await type(user, "Provider name", "SWAP_TEST");
    await type(user, "Public key (PEM or hex)", CLI_K1_PUBLIC_HEX);
    await user.click(screen.getByRole("radio", { name: "1" }));
    await type(user, /^Application name/, "sell");

    expect(output("APDU")).toHaveTextContent(`09535741505f54455354${CLI_K1_PUBLIC_HEX}`);
    expect(output("Ledger Live format").textContent).toContain(`${entry(1, "sell")},`);
  });

  it("writes the configuration of a coin", async () => {
    const user = setup();

    await user.click(screen.getByRole("radio", { name: "Coin" }));

    expect(screen.getByText("Enter the ticker and the application.")).toBeInTheDocument();

    await type(user, "Ticker", "USDT");
    await type(user, /^Application/, "Ethereum");

    expect(output("CAL Coin format")).toHaveTextContent("045553445408457468657265756d00");

    await type(user, /^Magnitude/, "6");
    await type(user, /^Chain ID/, "1");

    const config = "045553445408457468657265756d0e0455534454060000000000000001";
    expect(output("CAL Coin format")).toHaveTextContent(config);
    expect(
      isSignedByLedgerTestKey(output("Signature (not printed by the CLI)").textContent, config),
    ).toBe(true);
  });

  it("reports coin values that cannot be written", async () => {
    const user = setup();

    await user.click(screen.getByRole("radio", { name: "Coin" }));
    await type(user, "Ticker", "USDT");
    await type(user, /^Application/, "Ethereum");
    await type(user, /^Magnitude/, "six");

    expect(
      screen.getByText("Enter a whole decimal number, without a leading 0."),
    ).toBeInTheDocument();
    expect(screen.getByText("Fix the fields above.")).toBeInTheDocument();

    await type(user, /^Magnitude/, "300");

    expect(screen.getByRole("alert")).toHaveTextContent("it must be 0 to 255.");

    await type(user, /^Magnitude/, "6");
    await type(user, /^Chain ID/, "70000");

    expect(screen.getByText(/would write 4464/)).toBeInTheDocument();
  });

  it("keeps the values in the page", async () => {
    const expectNoLeak = watchForLeaks();
    const user = setup();

    await type(user, "Provider name", "SWAP_TEST");
    await type(user, "Public key (PEM or hex)", "not a key");
    expect(screen.getByText("Fix the fields above.")).toBeInTheDocument();
    await type(user, "Public key (PEM or hex)", CLI_K1_PUBLIC_PEM);

    expect(output("Signature")).toBeInTheDocument();
    expectNoLeak();
  });
});
