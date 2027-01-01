import { SegmentedControl, SegmentedControlButton } from "@ledgerhq/lumen-ui-react";
import { KeyInput, TEST_KEY_NOTE } from "../components/KeyInput";
import { Output } from "../components/Output";
import { Section } from "../components/Section";
import type { KeyType } from "./logic";
import type { HexViewModel } from "./useHexViewModel";
import { OptionGroup } from "../components/OptionGroup";

const KEY_LABELS: Record<KeyType, string> = {
  public: "Public key (PEM, PUBLIC KEY)",
  private: "Private key (PEM, EC PRIVATE KEY or PRIVATE KEY)",
};

export const HexView = ({
  curve,
  keyType,
  pem,
  hex,
  keyError,
  onCurveChange,
  onKeyTypeChange,
  onPemChange,
}: HexViewModel) => (
  <div className="flex flex-col gap-32">
    <Section title="Key type">
      <OptionGroup className="self-start" label="Key type">
        <SegmentedControl
          selectedValue={keyType}
          onSelectedChange={value => onKeyTypeChange(value as KeyType)}
          tabLayout="fit"
        >
          <SegmentedControlButton value="public">public</SegmentedControlButton>
          <SegmentedControlButton value="private">private</SegmentedControlButton>
        </SegmentedControl>
      </OptionGroup>
    </Section>

    <KeyInput
      title="Key"
      label={KEY_LABELS[keyType]}
      curve={curve}
      value={pem}
      error={keyError}
      note={keyType === "private" ? TEST_KEY_NOTE : undefined}
      onCurveChange={onCurveChange}
      onChange={onPemChange}
    />

    <Section title="Result">
      <div aria-live="polite" className="flex flex-col gap-12">
        {hex ? (
          <Output label="Hex value" value={hex} />
        ) : (
          <p className="body-2 text-muted">
            {keyError ? "Fix the key to convert it." : "Paste a key to convert it."}
          </p>
        )}
      </div>
    </Section>
  </div>
);
