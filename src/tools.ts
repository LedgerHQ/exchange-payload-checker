import { useSyncExternalStore } from "react";

export const TOOLS = [
  { id: "check", label: "Check" },
  { id: "generate", label: "Generate" },
  { id: "read", label: "Read" },
  { id: "hex", label: "Hex" },
] as const;

export type ToolId = (typeof TOOLS)[number]["id"];

/** Accepts the hash in another case, with a leading or trailing "/", or with a query. */
const toolOfHash = (hash: string): ToolId => {
  const name = hash
    .replace(/^#\/?/, "")
    .replace(/[/?].*$/, "")
    .toLowerCase();
  return TOOLS.find(({ id }) => id === name)?.id ?? "check";
};

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/** The tool named by the URL hash, the only part of the page state kept in the URL. */
export const useTool = (): ToolId =>
  useSyncExternalStore(subscribe, () => toolOfHash(window.location.hash));

export const selectTool = (tool: ToolId) => {
  window.location.hash = tool;
};
