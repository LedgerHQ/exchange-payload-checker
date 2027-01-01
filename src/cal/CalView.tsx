import { SegmentedControl, SegmentedControlButton, TextInput } from "@ledgerhq/lumen-ui-react";
import { Output } from "../components/Output";
import { ProviderFields } from "../components/ProviderFields";
import { Section } from "../components/Section";
import { Warnings } from "../components/Warnings";
import type { ProviderInfoVersion } from "../core/providerInfo";
import type { CalMode, CalViewModel } from "./useCalViewModel";
import { OptionGroup } from "../components/OptionGroup";

const Field = ({
  label,
  value,
  error,
  onChange,
}: {
  label: string;
  value: string;
  error?: string | null;
  onChange: (value: string) => void;
}) => (
  <TextInput
    label={label}
    value={value}
    onChange={event => onChange(event.target.value)}
    onClear={() => onChange("")}
    status={error ? "error" : undefined}
    helperText={error ?? undefined}
    spellCheck={false}
    autoComplete="off"
  />
);

const Provider = ({
  inputs,
  version,
  appName,
  result,
  pendingReason,
  onVersionChange,
  onAppNameChange,
}: CalViewModel["provider"]) => (
  <>
    <ProviderFields {...inputs}>
      <Field
        label="Application name (swap, sell or fund)"
        value={appName}
        onChange={onAppNameChange}
      />
      <div className="flex flex-col gap-8">
        <span className="body-3 text-muted">Signature version</span>
        <OptionGroup className="self-start" label="Signature version">
          <SegmentedControl
            selectedValue={String(version)}
            onSelectedChange={value => onVersionChange(Number(value) as ProviderInfoVersion)}
            tabLayout="fit"
          >
            <SegmentedControlButton value="1">1</SegmentedControlButton>
            <SegmentedControlButton value="2">2</SegmentedControlButton>
          </SegmentedControl>
        </OptionGroup>
        <p className="body-3 text-muted">
          Version 2 also signs the curve of the key. Version 1 signs the name and the key only.
        </p>
      </div>
    </ProviderFields>

    <Section title="Result">
      <div aria-live="polite" className="flex flex-col gap-12">
        {result ? (
          <>
            <Output label="Ledger Live format" value={result.live} />
            <Output label="CAL format" value={result.cal} />
            <Output label="APDU" value={result.apdu} />
            <Output label="Signature" value={result.signature} />
            <Warnings title="Check the provider" warnings={result.warnings} />
          </>
        ) : (
          <p className="body-2 text-muted">{pendingReason}</p>
        )}
      </div>
    </Section>
  </>
);

const Coin = ({ inputs, result, error, pendingReason }: CalViewModel["coin"]) => (
  <>
    <Section title="Coin">
      <Field label="Ticker" value={inputs.ticker} onChange={inputs.onTickerChange} />
      <Field
        label="Application (the coin app name, beware of the case)"
        value={inputs.appName}
        onChange={inputs.onAppNameChange}
      />
      <Field
        label="Magnitude (0 for no sub-configuration)"
        value={inputs.magnitude}
        error={inputs.magnitudeError}
        onChange={inputs.onMagnitudeChange}
      />
      <Field
        label="Chain ID (EVM only)"
        value={inputs.chainId}
        error={inputs.chainIdError}
        onChange={inputs.onChainIdChange}
      />
    </Section>

    <Section title="Result">
      <div aria-live="polite" className="flex flex-col gap-12">
        {result ? (
          <>
            <Output label="CAL Coin format" value={result.config} />
            <Output label="Signature (not printed by the CLI)" value={result.signature} />
            <Warnings title="Check the coin" warnings={result.warnings} />
          </>
        ) : error ? (
          <p role="alert" className="body-2 text-error">
            {error}
          </p>
        ) : (
          <p className="body-2 text-muted">{pendingReason}</p>
        )}
      </div>
    </Section>
  </>
);

export const CalView = ({ mode, onModeChange, provider, coin }: CalViewModel) => (
  <div className="flex flex-col gap-32">
    <Section title="CAL entry">
      <OptionGroup className="self-start" label="CAL entry">
        <SegmentedControl
          selectedValue={mode}
          onSelectedChange={value => onModeChange(value as CalMode)}
          tabLayout="fit"
        >
          <SegmentedControlButton value="provider">Provider</SegmentedControlButton>
          <SegmentedControlButton value="coin">Coin</SegmentedControlButton>
        </SegmentedControl>
      </OptionGroup>
    </Section>

    {mode === "provider" ? <Provider {...provider} /> : <Coin {...coin} />}
  </div>
);
