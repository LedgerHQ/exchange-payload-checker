import { useEffect, useId, useState } from "react";
import { Button } from "@ledgerhq/lumen-ui-react";

type CopyState = "idle" | "copied" | "failed";

const COPY_TEXTS: Record<CopyState, string> = {
  idle: "Copy",
  copied: "Copied",
  failed: "Copy failed",
};

/** How long "Copied" or "Copy failed" stays on the button. */
const FEEDBACK_MS = 2000;

const CopyButton = ({ label, value }: { label: string; value: string }) => {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <Button
      appearance="gray"
      size="sm"
      aria-label={`Copy ${label}`}
      onClick={() => {
        // The Clipboard API is missing outside a secure context.
        if (!navigator.clipboard) {
          setState("failed");
          return;
        }
        navigator.clipboard.writeText(value).then(
          () => setState("copied"),
          () => setState("failed"),
        );
      }}
    >
      <span aria-live="polite">{COPY_TEXTS[state]}</span>
    </Button>
  );
};

/** A result with its copy button. The value is shown as is, spaces, tabs and line breaks included. */
export const Output = ({ label, value }: { label: string; value: string }) => {
  const labelId = useId();

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between gap-12">
        <span id={labelId} className="body-3 text-muted">
          {label}
        </span>
        <CopyButton key={value} label={label} value={value} />
      </div>
      <output
        aria-labelledby={labelId}
        className="block rounded-md border border-muted-subtle px-12 py-8 font-mono body-3 break-all whitespace-pre-wrap text-base"
      >
        {value}
      </output>
    </div>
  );
};
