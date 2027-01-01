import { Output } from "../components/Output";
import { ProviderFields } from "../components/ProviderFields";
import { Section } from "../components/Section";
import { Warnings } from "../components/Warnings";
import type { SignViewModel } from "./useSignViewModel";

export const SignView = ({ inputs, result, pendingReason }: SignViewModel) => (
  <div className="flex flex-col gap-32">
    <ProviderFields {...inputs} />

    <Section title="Result">
      <div aria-live="polite" className="flex flex-col gap-12">
        {result ? (
          <>
            <Output label="APDU to sign" value={result.apdu} />
            <Output label="Signature value" value={result.signature} />
            <Warnings title="Check the provider" warnings={result.warnings} />
          </>
        ) : (
          <p className="body-2 text-muted">{pendingReason}</p>
        )}
      </div>
    </Section>
  </div>
);
