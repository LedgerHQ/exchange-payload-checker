import type { ReactNode } from "react";
import { TextInput } from "@ledgerhq/lumen-ui-react";
import { KeyInput } from "./KeyInput";
import { Section } from "./Section";
import type { ProviderInputs } from "./useProviderInputs";

type ProviderFieldsProps = ProviderInputs & { children?: ReactNode };

/** The provider name (`-n`) and its public key with its curve (`-c`), signed by Ledger. */
export const ProviderFields = ({
  name,
  nameError,
  curve,
  publicKey,
  publicKeyError,
  onNameChange,
  onCurveChange,
  onPublicKeyChange,
  children,
}: ProviderFieldsProps) => (
  <>
    <Section title="Provider">
      <TextInput
        label="Provider name"
        value={name}
        onChange={event => onNameChange(event.target.value)}
        onClear={() => onNameChange("")}
        status={nameError ? "error" : undefined}
        helperText={nameError ?? undefined}
        spellCheck={false}
        autoComplete="off"
      />
      {children}
    </Section>
    <KeyInput
      title="Provider public key"
      label="Public key (PEM or hex)"
      curve={curve}
      value={publicKey}
      error={publicKeyError}
      onCurveChange={onCurveChange}
      onChange={onPublicKeyChange}
    />
  </>
);
