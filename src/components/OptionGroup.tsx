import type { ReactNode } from "react";

/**
 * Names a group of options for screen readers. Lumen's SegmentedControl puts its aria-label on a
 * wrapper without a role, so the radio group inside it has no name.
 */
export const OptionGroup = ({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) => (
  <fieldset className={`m-0 min-w-0 border-0 p-0 ${className}`}>
    <legend className="sr-only">{label}</legend>
    {children}
  </fieldset>
);
