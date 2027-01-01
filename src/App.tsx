import type { ComponentType } from "react";
import { ExchangePayloadChecker } from "./checker";
import { PayloadGenerator } from "./generate";
import { KeyHexConverter } from "./hex";
import { PayloadReader } from "./read";
import { useTool, type ToolId } from "./tools";

const TOOL_PAGES: Record<ToolId, ComponentType> = {
  check: ExchangePayloadChecker,
  generate: PayloadGenerator,
  read: PayloadReader,
  hex: KeyHexConverter,
};

export const App = () => {
  const Page = TOOL_PAGES[useTool()];
  return <Page />;
};
