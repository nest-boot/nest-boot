import { BadRequestException } from "@nestjs/common";

import type { CompiledUploadLimit } from "../interfaces/compiled-upload-limit.interface.js";
import { normalizeMimeType } from "./normalize-mime-type.util.js";

/**
 * Resolves the configured maximum byte size for a content type.
 * @param uploadLimits - Compiled storage-level upload limits.
 * @param contentType - Content type of the upload source.
 * @param errorMessage - Error message thrown when no limit matches the content type.
 * @returns Maximum permitted file size in bytes.
 */
export function resolveUploadSourceLimit(
  uploadLimits: readonly CompiledUploadLimit[],
  contentType: string,
  errorMessage: string,
): number {
  const normalizedType = normalizeMimeType(contentType);
  const matchedRule = uploadLimits.find((candidate) =>
    candidate.matchesMimeType(normalizedType),
  );
  if (!matchedRule) {
    throw new BadRequestException(errorMessage);
  }
  return matchedRule.fileSize;
}
