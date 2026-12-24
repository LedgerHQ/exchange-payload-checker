import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  CLI_SELL_JSON,
  CLI_SELL_PAYLOAD,
  CLI_SWAP_JSON,
  CLI_SWAP_PAYLOAD,
} from "../test/cliSamples";
import { watchForLeaks } from "../test/privacy";
import { PayloadReader } from ".";

const setup = () => {
  const user = userEvent.setup();
  render(<PayloadReader />);
  return user;
};

async function paste(user: ReturnType<typeof userEvent.setup>, value: string) {
  await user.click(screen.getByLabelText(/^Payload/));
  await user.paste(value);
}

describe("PayloadReader", () => {
  it("prints a swap payload like the CLI", async () => {
    const user = setup();

    expect(screen.getByText("Paste a payload to read it.")).toBeInTheDocument();

    await paste(user, CLI_SWAP_PAYLOAD);

    expect(screen.getByRole("status", { name: "Info (encoded format: Url)" })).toHaveTextContent(
      CLI_SWAP_JSON,
    );
  });

  it("reads the payload as the selected exchange type", async () => {
    const user = setup();

    await paste(user, `  ${CLI_SELL_PAYLOAD}\n`);
    await user.click(screen.getByRole("radio", { name: "Sell" }));

    expect(screen.getByRole("status", { name: "Info (encoded format: RawUrl)" })).toHaveTextContent(
      CLI_SELL_JSON,
    );

    await user.click(screen.getByRole("radio", { name: "Fund" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "A text field of the payload is not UTF-8: check the exchange type.",
    );
  });

  it("warns about a payload the CLI reads but Ledger Live refuses", async () => {
    const user = setup();

    await paste(user, CLI_SWAP_PAYLOAD.replaceAll("-", "+").replaceAll("_", "/"));

    expect(screen.getByRole("status", { name: "Info (encoded format: Std)" })).toHaveTextContent(
      CLI_SWAP_JSON,
    );
    expect(screen.getByText("Check the payload")).toBeInTheDocument();
    expect(screen.getByText(/standard base64/)).toBeInTheDocument();
  });

  it("keeps the payload in the page, also when it cannot be read", async () => {
    const expectNoLeak = watchForLeaks();
    const user = setup();

    await paste(user, CLI_SWAP_PAYLOAD);
    expect(screen.getByRole("status", { name: /^Info/ })).toBeInTheDocument();
    await paste(user, "!");

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expectNoLeak();
  });

  it("shows why a payload cannot be read", async () => {
    const user = setup();

    await paste(user, "not base64!");

    expect(screen.getByRole("alert")).toHaveTextContent("The payload is not base64url or base64.");
  });
});
