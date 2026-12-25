import type { ComponentType } from "react";
import { CalInfoGenerator } from "./cal";
import { ExchangePayloadChecker } from "./checker";
import { PayloadGenerator } from "./generate";
import { KeyHexConverter } from "./hex";
import { PayloadReader } from "./read";
import { ProviderSigner } from "./sign";
import { useTool, type ToolId } from "./tools";

const TOOL_PAGES: Record<ToolId, ComponentType> = {
  check: ExchangePayloadChecker,
  generate: PayloadGenerator,
  read: PayloadReader,
  hex: KeyHexConverter,
  sign: ProviderSigner,
  cal: CalInfoGenerator,
};

export const App = () => {
  const Page = TOOL_PAGES[useTool()];
  return <Page />;
};
