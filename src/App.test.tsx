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

  it.each([
    ["#check", "Exchange Payload Checker"],
    ["#generate", "Exchange Payload Generator"],
    ["#read", "Exchange Payload Reader"],
    ["#hex", "Key to Hex"],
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
