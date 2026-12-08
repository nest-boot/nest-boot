import picomatch from "picomatch";

import {
  DEFAULT_FILE_UPLOAD_LIMITS,
  MAX_FILE_SIZE,
} from "../file-upload-limits.constants.js";
import type { CompiledUploadLimit } from "../interfaces/compiled-upload-limit.interface.js";
import type { FileUploadLimit } from "../interfaces/file-upload-limit.interface.js";
import { parseFileSize } from "./parse-file-size.util.js";

/**
 * Validates and compiles upload size and MIME type rules into matcher predicates.
 * @param limits - Configured upload rules; defaults to `DEFAULT_FILE_UPLOAD_LIMITS`.
 * @returns Compiled upload limit rules evaluated in declaration order.
 */
export function compileUploadLimits(
  limits?: readonly FileUploadLimit[],
): CompiledUploadLimit[] {
  const configuredLimits = limits ?? DEFAULT_FILE_UPLOAD_LIMITS;
  if (!Array.isArray(configuredLimits)) {
    throw new Error("Storage upload limits must be an array");
  }

  return (configuredLimits as readonly FileUploadLimit[]).map((limit) => {
    const fileSize = parseFileSize(limit.fileSize);
    if (fileSize > MAX_FILE_SIZE) {
      throw new Error(
        "Storage upload limit fileSize must be an integer between 1 byte and 1 GB",
      );
    }
    const rawPatterns: readonly unknown[] = Array.isArray(limit.mimeTypes)
      ? limit.mimeTypes
      : [""];
    if (
      rawPatterns.some(
        (pattern) => typeof pattern !== "string" || !pattern.trim(),
      )
    ) {
      throw new Error(
        "Storage upload limit mimeTypes must contain non-empty patterns",
      );
    }
    const patterns = (rawPatterns as readonly string[]).map((pattern) =>
      pattern.trim(),
    );
    if (patterns.some((pattern) => pattern.startsWith("!"))) {
      throw new Error("Storage upload limit mimeTypes must not use negation");
    }
    return {
      fileSize,
      matchesMimeType:
        patterns.length > 0
          ? picomatch(patterns, { nocase: true, nonegate: true })
          : () => false,
    };
  });
}
