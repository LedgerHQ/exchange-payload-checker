import { SegmentedControl, SegmentedControlButton, TextInput } from "@ledgerhq/lumen-ui-react";
import { Output } from "../components/Output";
import { Section } from "../components/Section";
import { Warnings } from "../components/Warnings";
import type { ReadType } from "./logic";
import type { ReadViewModel } from "./useReadViewModel";
import { OptionGroup } from "../components/OptionGroup";

const Result = ({ result }: { result: ReadViewModel["result"] }) => {
  if (!result) return <p className="body-2 text-muted">Paste a payload to read it.</p>;
  if (result.error !== undefined) {
    return (
      <p role="alert" className="body-2 text-error">
        {result.error}
      </p>
    );
  }
  return (
    <>
      <Output label={`Info (encoded format: ${result.format})`} value={result.json} />
      <Warnings title="Check the payload" warnings={result.warnings} />
    </>
  );
};

export const ReadView = ({
  type,
  payload,
  result,
  onTypeChange,
  onPayloadChange,
}: ReadViewModel) => (
  <div className="flex flex-col gap-32">
    <Section title="Payload">
      <div className="flex flex-col gap-8">
        <span className="body-3 text-muted">Exchange type</span>
        <OptionGroup className="self-start" label="Exchange type">
          <SegmentedControl
            selectedValue={type}
            onSelectedChange={value => onTypeChange(value as ReadType)}
            tabLayout="fit"
          >
            <SegmentedControlButton value="swap">Swap</SegmentedControlButton>
            <SegmentedControlButton value="sell">Sell</SegmentedControlButton>
            <SegmentedControlButton value="fund">Fund</SegmentedControlButton>
          </SegmentedControl>
        </OptionGroup>
      </div>
      <TextInput
        label="Payload (base64url)"
        multiline
        minLines={4}
        maxLines={12}
        value={payload}
        onChange={event => onPayloadChange(event.target.value)}
        onClear={() => onPayloadChange("")}
        spellCheck={false}
        autoComplete="off"
      />
    </Section>

    <Section title="Result">
      <div aria-live="polite" className="flex flex-col gap-12">
        <Result result={result} />
      </div>
    </Section>
  </div>
);
