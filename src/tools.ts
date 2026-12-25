import { useSyncExternalStore } from "react";

export const TOOLS = [
  { id: "check", label: "Check" },
  { id: "generate", label: "Generate" },
  { id: "read", label: "Read" },
  { id: "hex", label: "Hex" },
  { id: "sign", label: "Sign" },
  { id: "cal", label: "CAL" },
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

// The page of the new tool replaces the navigation, so its button gets the focus back on mount.
let focusOnOpen = false;

export const selectTool = (tool: ToolId) => {
  if (tool === toolOfHash(window.location.hash)) return;
  focusOnOpen = true;
  window.location.hash = tool;
};

/** Whether the tool was opened from the navigation, once. */
export const takeFocusRequest = (): boolean => {
  const requested = focusOnOpen;
  focusOnOpen = false;
  return requested;
};
