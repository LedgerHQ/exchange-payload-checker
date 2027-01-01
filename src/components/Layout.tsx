import { useEffect, useRef, type ReactNode } from "react";
import {
  Banner,
  SegmentedControl,
  SegmentedControlButton,
  ThemeProvider,
} from "@ledgerhq/lumen-ui-react";
import { TOOLS, selectTool, takeFocusRequest, useTool, type ToolId } from "../tools";
import { OptionGroup } from "./OptionGroup";

const DEFAULT_PRIVACY_NOTE =
  "The payload, signature and public key are never sent anywhere. Only the public Ledger provider list is fetched.";

type LayoutProps = {
  title: string;
  description?: string;
  privacyNote?: string;
  children: ReactNode;
};

export function Layout({
  title,
  description,
  privacyNote = DEFAULT_PRIVACY_NOTE,
  children,
}: LayoutProps) {
  const tool = useTool();
  const navigation = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!takeFocusRequest()) return;
    navigation.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
  }, []);

  return (
    <ThemeProvider colorScheme="system">
      <main className="bg-canvas min-h-screen px-24 py-32 body-2 text-base">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-24">
          <div ref={navigation} className="self-start">
            <OptionGroup label="Tool">
              <SegmentedControl
                selectedValue={tool}
                onSelectedChange={value => selectTool(value as ToolId)}
                tabLayout="fit"
              >
                {TOOLS.map(({ id, label }) => (
                  <SegmentedControlButton key={id} value={id}>
                    {label}
                  </SegmentedControlButton>
                ))}
              </SegmentedControl>
            </OptionGroup>
          </div>
          <header className="flex flex-col gap-8">
            <h1 className="heading-3 text-base">{title}</h1>
            {description ? <p className="body-2 text-muted">{description}</p> : null}
          </header>
          <Banner
            appearance="info"
            title="Runs entirely in your browser"
            description={privacyNote}
          />
          {/* Safari keeps the text of fields in the tab history unless their form says not to. */}
          <form
            autoComplete="off"
            className="flex flex-col gap-24"
            onSubmit={event => event.preventDefault()}
          >
            {/* Enter in a field clicks the first submit button of the form, which would otherwise be
                the clear button of a Lumen field. A disabled first one makes Enter do nothing. */}
            <button type="submit" disabled hidden aria-hidden="true" />
            {children}
          </form>
        </div>
      </main>
    </ThemeProvider>
  );
}
