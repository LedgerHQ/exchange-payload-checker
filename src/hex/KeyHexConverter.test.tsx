import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CLI_K1_PUBLIC_HEX, CLI_K1_PUBLIC_PEM, CLI_R1_PUBLIC_PEM } from "../test/cliSamples";
import { TEST_SCALAR, sec1Pem } from "../test/keys";
import { watchForLeaks } from "../test/privacy";
import { KeyHexConverter } from ".";

const setup = () => {
  const user = userEvent.setup();
  render(<KeyHexConverter />);
  return user;
};

async function paste(user: ReturnType<typeof userEvent.setup>, label: RegExp, value: string) {
  await user.click(screen.getByLabelText(label));
  await user.paste(value);
}

describe("KeyHexConverter", () => {
  it("prints a public key like the CLI", async () => {
    const user = setup();

    expect(screen.getByText("Paste a key to convert it.")).toBeInTheDocument();

    await paste(user, /^Public key/, CLI_K1_PUBLIC_PEM);

    expect(screen.getByRole("status", { name: "Hex value" })).toHaveTextContent(CLI_K1_PUBLIC_HEX);
  });

  it("prints a private key", async () => {
    const user = setup();

    await user.click(screen.getByRole("radio", { name: "private" }));
    await paste(user, /^Private key/, sec1Pem(TEST_SCALAR, "secp256k1"));

    expect(screen.getByRole("status", { name: "Hex value" })).toHaveTextContent("07".repeat(32));
  });

  it("keeps the private key in the page", async () => {
    const expectNoLeak = watchForLeaks();
    const user = setup();

    await user.click(screen.getByRole("radio", { name: "private" }));
    await paste(user, /^Private key/, sec1Pem(TEST_SCALAR, "secp256k1"));

    expect(screen.getByRole("status", { name: "Hex value" })).toBeInTheDocument();
    expectNoLeak();
  });

  it("asks to switch the curve for a key on the other curve", async () => {
    const user = setup();

    await paste(user, /^Public key/, CLI_R1_PUBLIC_PEM);

    expect(
      screen.getByText("This key is on secp256r1: switch the curve to r1."),
    ).toBeInTheDocument();
    expect(screen.getByText("Fix the key to convert it.")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "secp256r1 (r1)" }));

    expect(screen.getByRole("status", { name: "Hex value" })).toHaveTextContent(/^047c13/);
  });

  it("keeps a private key that is not valid in the page", async () => {
    const expectNoLeak = watchForLeaks();
    const user = setup();

    await user.click(screen.getByRole("radio", { name: "private" }));
    await paste(user, /^Private key/, sec1Pem(new Uint8Array(32), "secp256k1"));

    expect(screen.getByText("Fix the key to convert it.")).toBeInTheDocument();
    expectNoLeak();
  });

  it("loads a key file saved as UTF-16, as Windows PowerShell writes it", async () => {
    const user = setup();
    const utf16 = new Uint8Array([0xff, 0xfe, ...Buffer.from(CLI_K1_PUBLIC_PEM, "utf16le")]);

    await user.upload(screen.getByLabelText("PEM file"), new File([utf16], "pub.pem"));

    expect(await screen.findByRole("status", { name: "Hex value" })).toHaveTextContent(
      CLI_K1_PUBLIC_HEX,
    );
  });

  it("refuses a file too large to be a key", async () => {
    const user = setup();

    await user.upload(
      screen.getByLabelText("PEM file"),
      new File([new Uint8Array(100_000)], "big.pem"),
    );

    expect(await screen.findByText(/This file is 100000 bytes/)).toBeInTheDocument();
  });

  it("says when a file cannot be read", async () => {
    const user = setup();
    const file = new File(["x"], "key.pem");
    file.arrayBuffer = () => Promise.reject(new Error("NotReadableError"));

    await user.upload(screen.getByLabelText("PEM file"), file);

    expect(await screen.findByText("Could not read this file.")).toBeInTheDocument();
  });

  it("loads the key from a file", async () => {
    const user = setup();

    await user.upload(screen.getByLabelText("PEM file"), new File([CLI_K1_PUBLIC_PEM], "pub.pem"));

    expect(await screen.findByRole("status", { name: "Hex value" })).toHaveTextContent(
      CLI_K1_PUBLIC_HEX,
    );
  });
});
