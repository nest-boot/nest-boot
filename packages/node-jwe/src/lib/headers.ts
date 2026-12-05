import { JOSENotSupported, JWEInvalid } from "../errors.js";
import type { CompactJWEHeaderParameters } from "../types.js";
import { isPlainObject } from "./base64url.js";

/**
 * Validates an algorithm allowlist option array (`keyManagementAlgorithms` / `contentEncryptionAlgorithms`).
 * @param optionName - Option name used in `TypeError` diagnostics.
 * @param algorithms - Optional list of algorithm identifiers.
 * @returns Set of allowed algorithm identifiers, or `undefined` when omitted.
 */
export function validateAlgorithmOption(
  optionName: string,
  algorithms?: string[],
): Set<string> | undefined {
  if (
    algorithms !== undefined &&
    (!Array.isArray(algorithms) ||
      algorithms.some((item) => typeof item !== "string"))
  ) {
    throw new TypeError(`"${optionName}" option must be an array of strings`);
  }
  return algorithms ? new Set(algorithms) : undefined;
}

/**
 * Validates and normalizes JWE headers, `"crit"`, `"zip"`, `"alg"`, and `"enc"` parameters.
 * @param protectedHeader - Caller-supplied or parsed JWE Protected Header.
 * @param crit - Optional map of recognized critical extension header parameters.
 * @param isProducer - Whether this validation runs during encryption (`true`) or decryption (`false`).
 * @returns Normalized protected header, optional serialized JSON string, `alg`, and `enc`.
 */
export function validateJweHeaders(
  protectedHeader: CompactJWEHeaderParameters,
  crit: Record<string, boolean> | undefined,
  isProducer: true,
): {
  header: CompactJWEHeaderParameters;
  serializedHeader: string;
  alg: string;
  enc: string;
};
export function validateJweHeaders(
  protectedHeader: CompactJWEHeaderParameters,
  crit: Record<string, boolean> | undefined,
  isProducer: false,
): {
  header: CompactJWEHeaderParameters;
  serializedHeader: undefined;
  alg: string;
  enc: string;
};
export function validateJweHeaders(
  protectedHeader: CompactJWEHeaderParameters,
  crit: Record<string, boolean> | undefined,
  isProducer: boolean,
): {
  header: CompactJWEHeaderParameters;
  serializedHeader: string | undefined;
  alg: string;
  enc: string;
} {
  let header = protectedHeader;
  let serializedHeader: string | undefined;
  if (isProducer) {
    let parsed: unknown;
    try {
      serializedHeader = JSON.stringify(protectedHeader);
      parsed = JSON.parse(serializedHeader);
    } catch (cause) {
      throw new JWEInvalid("JOSE Header is not valid JSON", { cause });
    }
    if (!isPlainObject(parsed)) {
      throw new JWEInvalid("JOSE Header is not a JSON object");
    }
    header = parsed as CompactJWEHeaderParameters;
    if (
      Array.isArray(header.crit) &&
      new Set(header.crit).size !== header.crit.length
    ) {
      throw new JWEInvalid(
        '"crit" (Critical) Header Parameter MUST NOT contain duplicate values',
      );
    }
  }

  if (header.crit !== undefined) {
    if (
      !Array.isArray(header.crit) ||
      header.crit.length === 0 ||
      header.crit.some((item) => typeof item !== "string" || item.length === 0)
    ) {
      throw new JWEInvalid(
        '"crit" (Critical) Header Parameter MUST be an array of non-empty strings when present',
      );
    }
    for (const parameter of header.crit) {
      if (crit === undefined || !Object.hasOwn(crit, parameter)) {
        throw new JOSENotSupported(
          `Extension Header Parameter "${parameter}" is not recognized`,
        );
      }
      if (
        !Object.hasOwn(header, parameter) ||
        header[parameter] === undefined
      ) {
        throw new JWEInvalid(
          `Extension Header Parameter "${parameter}" is missing`,
        );
      }
    }
  }

  if (header.zip !== undefined && header.zip !== "DEF") {
    throw new JOSENotSupported(
      'Unsupported JWE "zip" (Compression Algorithm) Header Parameter value.',
    );
  }

  const { alg, enc } = header;
  if (typeof alg !== "string" || !alg) {
    throw new JWEInvalid(
      isProducer
        ? 'JWE "alg" (Algorithm) Header Parameter missing or invalid'
        : "missing JWE Algorithm (alg) in JWE Header",
    );
  }
  if (typeof enc !== "string" || !enc) {
    throw new JWEInvalid(
      isProducer
        ? 'JWE "enc" (Encryption Algorithm) Header Parameter missing or invalid'
        : "missing JWE Encryption Algorithm (enc) in JWE Header",
    );
  }

  return {
    header,
    serializedHeader,
    alg,
    enc,
  };
}
