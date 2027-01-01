import { useCallback, useMemo, useState } from "react";
import type { SwapPayloadIssue } from "@ledgerhq/hw-app-exchange";
import { checkPayload, resultBanner, type ResultBanner } from "../checker/logic";
import { bytesToHex } from "../core/bytes";
import type { Curve } from "../core/curves";
import { resolveSigningKey } from "../core/privateKey";
import type { SignFormat } from "../core/sign";
import {
  SAMPLE_PAYLOADS,
  encodePayloadJson,
  generatePayload,
  pendingReasonOf,
  type GenerateType,
} from "./logic";

export type GenerateResult = {
  payload: string;
  signature: string;
  publicKeyHex: string;
  banner: ResultBanner;
  issues: SwapPayloadIssue[];
};

export type GenerateViewModel = {
  type: GenerateType;
  format: SignFormat;
  curve: Curve;
  json: string;
  pem: string;
  payloadErrors: string[];
  payloadWarnings: string[];
  keyError: string | null;
  result: GenerateResult | null;
  pendingReason: string | null;
  onTypeChange: (value: GenerateType) => void;
  onFormatChange: (value: SignFormat) => void;
  onCurveChange: (value: Curve) => void;
  onJsonChange: (value: string) => void;
  onLoadSample: () => void;
  onPemChange: (value: string) => void;
};

// Privacy: the private key stays in this state, never sent, logged, stored or put in the URL.
export const useGenerateViewModel = (): GenerateViewModel => {
  const [type, setType] = useState<GenerateType>("swap");
  const [format, setFormat] = useState<SignFormat>("jwt");
  const [curve, setCurve] = useState<Curve>("secp256k1");
  const [jsons, setJsons] = useState<Record<GenerateType, string>>({ swap: "", sell: "" });
  const [pem, setPem] = useState("");

  const json = jsons[type];
  const hasJson = json.trim() !== "";
  const hasPem = pem.trim() !== "";

  const encoding = useMemo(
    () => (hasJson ? encodePayloadJson(type, json) : null),
    [hasJson, type, json],
  );
  const signingKey = useMemo(
    () => (hasPem ? resolveSigningKey(pem, curve) : null),
    [hasPem, pem, curve],
  );
  const keyError = signingKey?.error ?? null;

  const result = useMemo((): GenerateResult | null => {
    if (!encoding?.bytes || !signingKey?.value) return null;
    const { payload, signature, publicKey } = generatePayload(
      encoding.bytes,
      signingKey.value,
      format,
    );
    const report = checkPayload(type === "sell" ? "sellNg" : "swapNg", {
      payload,
      signature,
      partnerPublicKey: { curve: signingKey.value.curve, data: publicKey },
    });
    return {
      payload,
      signature,
      publicKeyHex: bytesToHex(publicKey),
      banner: resultBanner(report),
      issues: report.issues,
    };
  }, [encoding, signingKey, format, type]);

  const onJsonChange = useCallback(
    (value: string) => setJsons(current => ({ ...current, [type]: value })),
    [type],
  );
  const onLoadSample = useCallback(() => onJsonChange(SAMPLE_PAYLOADS[type]), [onJsonChange, type]);

  return {
    type,
    format,
    curve,
    json,
    pem,
    payloadErrors: encoding?.errors ?? [],
    payloadWarnings: encoding?.warnings ?? [],
    keyError,
    result,
    pendingReason: pendingReasonOf({
      json: json.trim(),
      pem: pem.trim(),
      hasPayloadErrors: (encoding?.errors.length ?? 0) > 0,
      keyError,
    }),
    onTypeChange: setType,
    onFormatChange: setFormat,
    onCurveChange: setCurve,
    onJsonChange,
    onLoadSample,
    onPemChange: setPem,
  };
};
