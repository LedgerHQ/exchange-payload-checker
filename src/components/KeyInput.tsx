import { useRef, useState } from "react";
import {
  Button,
  SegmentedControl,
  SegmentedControlButton,
  TextInput,
} from "@ledgerhq/lumen-ui-react";
import { CURVE_FLAGS, type Curve } from "../core/curves";
import { MAX_KEY_FILE_BYTES, readKeyFile } from "./readKeyFile";
import { Section } from "./Section";
import { OptionGroup } from "./OptionGroup";

type KeyInputProps = {
  title: string;
  label: string;
  curve: Curve;
  value: string;
  error: string | null;
  note?: string;
  onCurveChange: (value: Curve) => void;
  onChange: (value: string) => void;
};

/** The curve (the `-c` flag of the CLI) and a key, pasted or read from a file in the browser. */
export const KeyInput = ({
  title,
  label,
  curve,
  value,
  error,
  note,
  onCurveChange,
  onChange,
}: KeyInputProps) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  // Only the last file chosen is loaded, whichever read ends first.
  const lastRead = useRef(0);

  const loadFile = (file: File) => {
    const read = ++lastRead.current;
    if (file.size > MAX_KEY_FILE_BYTES) {
      setFileError(`This file is ${file.size} bytes: a key file is under ${MAX_KEY_FILE_BYTES}.`);
      return;
    }
    readKeyFile(file).then(
      text => {
        if (read !== lastRead.current) return;
        setFileError(null);
        onChange(text);
      },
      () => {
        if (read === lastRead.current) setFileError("Could not read this file.");
      },
    );
  };
  const shownError = fileError ?? error;

  return (
    <Section title={title}>
      <OptionGroup className="self-start" label="Curve">
        <SegmentedControl
          selectedValue={curve}
          onSelectedChange={selected => onCurveChange(selected as Curve)}
          tabLayout="fit"
        >
          {Object.entries(CURVE_FLAGS).map(([name, flag]) => (
            <SegmentedControlButton key={name} value={name}>
              {`${name} (${flag})`}
            </SegmentedControlButton>
          ))}
        </SegmentedControl>
      </OptionGroup>
      <TextInput
        label={label}
        multiline
        minLines={4}
        maxLines={8}
        value={value}
        onChange={event => {
          setFileError(null);
          onChange(event.target.value);
        }}
        onClear={() => {
          setFileError(null);
          onChange("");
        }}
        status={shownError ? "error" : undefined}
        helperText={shownError ?? undefined}
        spellCheck={false}
        autoComplete="off"
      />
      <input
        ref={fileInput}
        type="file"
        accept=".pem,.key,.txt"
        className="hidden"
        aria-label="PEM file"
        onChange={event => {
          const file = event.target.files?.[0];
          if (file) loadFile(file);
          event.target.value = "";
        }}
      />
      <Button
        appearance="gray"
        size="sm"
        onClick={() => fileInput.current?.click()}
        className="self-start"
      >
        Load key file
      </Button>
      {note ? <p className="body-3 text-muted">{note}</p> : null}
    </Section>
  );
};

export const TEST_KEY_NOTE =
  "Use a key made for tests. The key of a production integration belongs in the key storage of your backend, not in a browser.";
