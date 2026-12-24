import { Banner } from "@ledgerhq/lumen-ui-react";

/**
 * What a result has that Ledger Live, the Exchange app or the CLI would not accept as it is. One
 * item per warning, outside the banner description, which cuts long text after a few lines.
 */
export const Warnings = ({ title, warnings }: { title: string; warnings: string[] }) =>
  warnings.length > 0 ? (
    <div className="flex flex-col gap-8">
      <Banner appearance="warning" title={title} />
      <ul className="flex list-disc flex-col gap-4 pl-24 body-2 text-base">
        {warnings.map(warning => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </div>
  ) : null;
