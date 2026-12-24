import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TEST_SCALAR, sec1Pem } from "../test/keys";
import { watchForLeaks } from "../test/privacy";
import { PayloadGenerator } from ".";
import { SAMPLE_PAYLOADS } from "./logic";

const K1_PEM = sec1Pem(TEST_SCALAR, "secp256k1");
const R1_PEM = sec1Pem(TEST_SCALAR, "secp256r1");

const setup = () => {
  const user = userEvent.setup();
  render(<PayloadGenerator />);
  return user;
};

const resultSection = () => within(screen.getByRole("heading", { name: "Result" }).parentElement!);
const output = (name: string) => screen.getByRole("status", { name });

async function paste(user: ReturnType<typeof userEvent.setup>, label: RegExp, value: string) {
  const input = screen.getByLabelText(label);
  await user.click(input);
  await user.paste(value);
}

describe("PayloadGenerator", () => {
  it("generates the swap sample and checks it like Ledger Live", async () => {
    const user = setup();

    expect(
      resultSection().getByText("Enter the payload as JSON, or load the sample."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    expect(
      resultSection().getByText("Paste the private key to sign the payload."),
    ).toBeInTheDocument();

    await paste(user, /^Private key/, K1_PEM);

    expect(output("Result payload base64")).toHaveTextContent(/^Cip[\w-]+=*$/);
    expect(output("Result signature base64")).toHaveTextContent(/^[\w-]{86}==$/);
    expect(output("Public key (hex)")).toHaveTextContent(/^04[0-9a-f]{128}$/);
    expect(resultSection().getByText("Valid")).toBeInTheDocument();
  });

  it("keeps one payload per transaction type", async () => {
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await user.click(screen.getByRole("radio", { name: "Sell" }));
    expect(screen.getByLabelText(/^Payload/)).toHaveValue("");

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await paste(user, /^Private key/, K1_PEM);
    expect(screen.getByLabelText(/^Payload/)).toHaveValue(SAMPLE_PAYLOADS.sell);
    expect(resultSection().getByText("Valid")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Swap" }));
    expect(screen.getByLabelText(/^Payload/)).toHaveValue(SAMPLE_PAYLOADS.swap);
  });

  it("asks to switch the curve for a key on the other curve", async () => {
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await paste(user, /^Private key/, R1_PEM);

    expect(
      screen.getByText("This key is on secp256r1: switch the curve to r1."),
    ).toBeInTheDocument();
    expect(
      resultSection().getByText("Fix the private key to sign the payload."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "secp256r1 (r1)" }));

    expect(resultSection().getByText("Valid")).toBeInTheDocument();
  });

  it("reports that Ledger Live rejects a raw format signature", async () => {
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await paste(user, /^Private key/, K1_PEM);
    await user.click(screen.getByRole("radio", { name: "raw" }));

    expect(resultSection().getByText("Invalid")).toBeInTheDocument();
    expect(resultSection().getByText("SIGNATURE_WITHOUT_DOT_PREFIX")).toBeInTheDocument();
  });

  it("shows the payload errors instead of a result", async () => {
    const user = setup();

    await paste(user, /^Payload/, '{ "amountToProvider": "1150" }');
    await paste(user, /^Private key/, K1_PEM);

    expect(
      screen.getByText(/"amountToProvider" must be a non-negative integer/),
    ).toBeInTheDocument();
    expect(resultSection().getByText("Fix the payload to generate it.")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Result payload base64" })).not.toBeInTheDocument();
  });

  it("warns about an unknown field and still generates", async () => {
    const user = setup();

    await paste(user, /^Payload/, '{ "payinAdress": "bc1q" }');
    await paste(user, /^Private key/, K1_PEM);

    expect(screen.getByText('Unknown field "payinAdress" is ignored.')).toBeInTheDocument();
    expect(output("Result payload base64")).toBeInTheDocument();
  });

  it("loads the private key from a file", async () => {
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await user.upload(
      screen.getByLabelText("PEM file"),
      new File([K1_PEM], "key.pem", { type: "application/x-pem-file" }),
    );

    expect(await resultSection().findByText("Valid")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Private key/)).toHaveValue(K1_PEM);
  });

  it("copies a result", async () => {
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await paste(user, /^Private key/, K1_PEM);
    await user.click(screen.getByRole("button", { name: "Copy Result payload base64" }));

    expect(
      await screen.findByRole("button", { name: "Copy Result payload base64" }),
    ).toHaveTextContent("Copied");
    expect(await navigator.clipboard.readText()).toBe(output("Result payload base64").textContent);
  });

  it("says when a result cannot be copied", async () => {
    const user = setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await paste(user, /^Private key/, K1_PEM);
    await user.click(screen.getByRole("button", { name: "Copy Result signature base64" }));

    expect(
      await screen.findByRole("button", { name: "Copy Result signature base64" }),
    ).toHaveTextContent("Copy failed");
  });

  it("keeps the private key in the page", async () => {
    const expectNoLeak = watchForLeaks();
    const user = setup();

    await user.click(screen.getByRole("button", { name: "Load sample" }));
    await paste(user, /^Private key/, K1_PEM);

    expect(resultSection().getByText("Valid")).toBeInTheDocument();
    expectNoLeak();
  });
});
