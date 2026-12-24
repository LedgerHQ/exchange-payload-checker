import {
  Banner,
  Button,
  SegmentedControl,
  SegmentedControlButton,
  TextInput,
} from "@ledgerhq/lumen-ui-react";
import { IssuesTable } from "../components/IssuesTable";
import { KeyInput, TEST_KEY_NOTE } from "../components/KeyInput";
import { Output } from "../components/Output";
import { Section } from "../components/Section";
import { Warnings } from "../components/Warnings";
import type { SignFormat } from "../core/sign";
import type { GenerateType } from "./logic";
import type { GenerateResult, GenerateViewModel } from "./useGenerateViewModel";
import { OptionGroup } from "../components/OptionGroup";

const FORMAT_HELPERS: Record<SignFormat, string> = {
  jwt: 'jwt signs "." + payload, which is what Ledger Live and the Exchange app verify.',
  raw: "raw signs the payload as it is. Ledger Live rejects this signature for Swap NG and Sell NG.",
};

const TransactionInputs = ({ type, format, onTypeChange, onFormatChange }: GenerateViewModel) => (
  <Section title="Transaction">
    <div className="flex flex-wrap gap-24">
      <div className="flex flex-col gap-8">
        <span className="body-3 text-muted">Transaction type</span>
        <OptionGroup label="Transaction type">
          <SegmentedControl
            selectedValue={type}
            onSelectedChange={value => onTypeChange(value as GenerateType)}
            tabLayout="fit"
          >
            <SegmentedControlButton value="swap">Swap</SegmentedControlButton>
            <SegmentedControlButton value="sell">Sell</SegmentedControlButton>
          </SegmentedControl>
        </OptionGroup>
      </div>
      <div className="flex flex-col gap-8">
        <span className="body-3 text-muted">Sign format</span>
        <OptionGroup label="Sign format">
          <SegmentedControl
            selectedValue={format}
            onSelectedChange={value => onFormatChange(value as SignFormat)}
            tabLayout="fit"
          >
            <SegmentedControlButton value="jwt">jwt</SegmentedControlButton>
            <SegmentedControlButton value="raw">raw</SegmentedControlButton>
          </SegmentedControl>
        </OptionGroup>
      </div>
    </div>
    <p className="body-3 text-muted">{FORMAT_HELPERS[format]}</p>
  </Section>
);

const PayloadInput = ({
  type,
  json,
  payloadErrors,
  payloadWarnings,
  onJsonChange,
  onLoadSample,
}: GenerateViewModel) => (
  <Section title="Payload">
    <TextInput
      label={`Payload (JSON, the input file of "exchange-tool generate ${type}")`}
      multiline
      minLines={8}
      maxLines={20}
      value={json}
      onChange={event => onJsonChange(event.target.value)}
      onClear={() => onJsonChange("")}
      status={payloadErrors.length > 0 ? "error" : undefined}
      helperText={payloadErrors.join(" ") || undefined}
      spellCheck={false}
      autoComplete="off"
    />
    <Button appearance="gray" size="sm" onClick={onLoadSample} className="self-start">
      Load sample
    </Button>
    <Warnings title="Check the payload" warnings={payloadWarnings} />
  </Section>
);

const Result = ({ payload, signature, publicKeyHex, banner, issues }: GenerateResult) => (
  <>
    <Output label="Result payload base64" value={payload} />
    <Output label="Result signature base64" value={signature} />
    <Output label="Public key (hex)" value={publicKeyHex} />
    <h3 className="body-1-semi-bold text-base">Ledger Live check</h3>
    <Banner {...banner} />
    {issues.length > 0 ? <IssuesTable issues={issues} /> : null}
  </>
);

export const GenerateView = (viewModel: GenerateViewModel) => {
  const { result, pendingReason } = viewModel;

  return (
    <div className="flex flex-col gap-32">
      <TransactionInputs {...viewModel} />
      <PayloadInput {...viewModel} />
      <KeyInput
        title="Private key"
        label="Private key (PEM, EC PRIVATE KEY or PRIVATE KEY)"
        curve={viewModel.curve}
        value={viewModel.pem}
        error={viewModel.keyError}
        note={TEST_KEY_NOTE}
        onCurveChange={viewModel.onCurveChange}
        onChange={viewModel.onPemChange}
      />

      <Section title="Result">
        <div aria-live="polite" className="flex flex-col gap-12">
          {result ? <Result {...result} /> : <p className="body-2 text-muted">{pendingReason}</p>}
        </div>
      </Section>
    </div>
  );
};
