import { STORAGE_TOKEN_META_KEY } from "../constants/storage.constants.js";

/**
 * Removes internal temporary upload token metadata before copying to permanent storage.
 * @param metadata - Source S3 user metadata dictionary.
 * @returns Cleaned user metadata, or `undefined` when empty.
 */
export function stripInternalUploadMetadata(
  metadata: Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!metadata) {
    return undefined;
  }
  const entries = Object.entries(metadata).filter(
    ([key]) => key !== STORAGE_TOKEN_META_KEY,
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}
