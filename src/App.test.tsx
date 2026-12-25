import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async () => new Response("[]")),
  );
});

afterEach(() => {
  window.location.hash = "";
});

describe("App", () => {
  it("opens the checker by default and switches tool through the URL hash", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByRole("heading", { name: "Exchange Payload Checker" })).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Generate" }));

    expect(
      await screen.findByRole("heading", { name: "Exchange Payload Generator" }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe("#generate");

    await user.click(screen.getByRole("radio", { name: "Check" }));

    expect(
      await screen.findByRole("heading", { name: "Exchange Payload Checker" }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe("#check");
  });

  it("keeps the focus on the tool button after a switch", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("radio", { name: "Hex" }));

    expect(await screen.findByRole("heading", { name: "Key to Hex" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Hex" })).toHaveFocus();
  });

  it("names every group of options", () => {
    render(<App />);

    expect(screen.getByRole("group", { name: "Tool" })).toContainElement(
      screen.getByRole("radio", { name: "Generate" }),
    );
    for (const radioGroup of screen.getAllByRole("radiogroup")) {
      expect(radioGroup.closest("fieldset")?.querySelector("legend")?.textContent).not.toBe("");
    }
  });

  it.each([
    ["#check", "Exchange Payload Checker"],
    ["#generate", "Exchange Payload Generator"],
    ["#read", "Exchange Payload Reader"],
    ["#hex", "Key to Hex"],
    ["#sign", "Provider Signer"],
    ["#cal", "CAL Info Generator"],
    ["#unknown", "Exchange Payload Checker"],
    ["#Generate", "Exchange Payload Generator"],
    ["#/read/", "Exchange Payload Reader"],
    ["#hex?tab=1", "Key to Hex"],
  ])("opens the tool named by the URL hash %s", (hash, title) => {
    window.location.hash = hash;
    render(<App />);

    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
  });
});
