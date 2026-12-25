import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CLI_K1_PUBLIC_HEX, CLI_K1_PUBLIC_PEM, CLI_R1_PUBLIC_HEX } from "../test/cliSamples";
import { isSignedByLedgerTestKey } from "../test/ledgerSignature";
import { watchForLeaks } from "../test/privacy";
import { ProviderSigner } from ".";

const setup = () => {
  const user = userEvent.setup();
  render(<ProviderSigner />);
  return user;
};

const output = (name: string) => screen.getByRole("status", { name });

async function paste(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
  await user.click(screen.getByLabelText(label));
  await user.paste(value);
}

describe("ProviderSigner", () => {
  it("signs the message of the CLI for a PEM key", async () => {
    const user = setup();

    expect(screen.getByText("Enter the provider name and its public key.")).toBeInTheDocument();

    await paste(user, "Provider name", "SELL_TEST");
    await paste(user, "Public key (PEM or hex)", CLI_K1_PUBLIC_PEM);

    const apdu = `0953454c4c5f5445535400${CLI_K1_PUBLIC_HEX}`;
    expect(output("APDU to sign")).toHaveTextContent(apdu);
    expect(isSignedByLedgerTestKey(output("Signature value").textContent, apdu)).toBe(true);
    expect(screen.queryByText("Check the provider")).not.toBeInTheDocument();
  });

  it("signs a key given in hex on the selected curve", async () => {
    const user = setup();

    await paste(user, "Provider name", "SELL_TEST");
    await paste(user, "Public key (PEM or hex)", CLI_R1_PUBLIC_HEX);

    expect(
      screen.getByText("This is not a secp256k1 public key in PEM or hex."),
    ).toBeInTheDocument();
    expect(screen.getByText("Fix the fields above.")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "secp256r1 (r1)" }));

    expect(output("APDU to sign")).toHaveTextContent(`0953454c4c5f5445535401${CLI_R1_PUBLIC_HEX}`);
  });

  it("warns about a name the Exchange app refuses", async () => {
    const user = setup();

    await paste(user, "Provider name", "A_NAME_THAT_IS_TOO_LONG");
    await paste(user, "Public key (PEM or hex)", CLI_K1_PUBLIC_HEX);

    expect(output("Signature value")).toBeInTheDocument();
    expect(
      screen.getByText("The name is 23 bytes: the Exchange app only accepts 3 to 15."),
    ).toBeInTheDocument();
  });

  it("rejects a name that cannot be signed", async () => {
    const user = setup();

    await paste(user, "Provider name", "a".repeat(256));
    await paste(user, "Public key (PEM or hex)", CLI_K1_PUBLIC_HEX);

    expect(screen.getByText(/The name is 256 bytes/)).toBeInTheDocument();
    expect(screen.getByText("Fix the fields above.")).toBeInTheDocument();
  });

  it("keeps the values in the page", async () => {
    const expectNoLeak = watchForLeaks();
    const user = setup();

    await paste(user, "Provider name", "SELL_TEST");
    await paste(user, "Public key (PEM or hex)", CLI_K1_PUBLIC_PEM);

    expect(output("Signature value")).toBeInTheDocument();
    expectNoLeak();
  });
});
