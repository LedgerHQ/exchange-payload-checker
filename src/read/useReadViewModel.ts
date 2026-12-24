import { useCallback, useMemo, useState } from "react";
import { readPayload, type ReadResult, type ReadType } from "./logic";

export type ReadViewModel = {
  type: ReadType;
  payload: string;
  result: ReadResult | null;
  onTypeChange: (value: ReadType) => void;
  onPayloadChange: (value: string) => void;
};

// Privacy: the payload stays in this state, never sent, logged, stored or put in the URL.
export const useReadViewModel = (): ReadViewModel => {
  const [type, setType] = useState<ReadType>("swap");
  const [payload, setPayload] = useState("");

  const trimmed = payload.trim();
  const result = useMemo(() => (trimmed ? readPayload(type, trimmed) : null), [type, trimmed]);
  const onTypeChange = useCallback((value: ReadType) => setType(value), []);

  return { type, payload, result, onTypeChange, onPayloadChange: setPayload };
};
