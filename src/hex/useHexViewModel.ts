import { useMemo, useState } from "react";
import type { Curve } from "../core/curves";
import { keyToHex, type KeyType } from "./logic";

export type HexViewModel = {
  curve: Curve;
  keyType: KeyType;
  pem: string;
  hex: string | null;
  keyError: string | null;
  onCurveChange: (value: Curve) => void;
  onKeyTypeChange: (value: KeyType) => void;
  onPemChange: (value: string) => void;
};

// Privacy: the key stays in this state, never sent, logged, stored or put in the URL.
export const useHexViewModel = (): HexViewModel => {
  const [curve, setCurve] = useState<Curve>("secp256k1");
  const [keyType, setKeyType] = useState<KeyType>("public");
  const [pem, setPem] = useState("");

  const hasPem = pem.trim() !== "";
  const converted = useMemo(
    () => (hasPem ? keyToHex(pem, curve, keyType) : null),
    [hasPem, pem, curve, keyType],
  );

  return {
    curve,
    keyType,
    pem,
    hex: converted?.value ?? null,
    keyError: converted?.error ?? null,
    onCurveChange: setCurve,
    onKeyTypeChange: setKeyType,
    onPemChange: setPem,
  };
};
