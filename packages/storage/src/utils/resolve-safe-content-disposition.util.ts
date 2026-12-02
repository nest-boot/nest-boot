import { isSafeInlinePreviewMimeType } from "../constants/storage.constants.js";
import { isAttachmentDisposition } from "./is-attachment-disposition.util.js";
import { normalizeMimeType } from "./normalize-mime-type.util.js";

/**
 * Ensures active or unknown MIME types always store an `attachment` `Content-Disposition`.
 * @param mimeType - Object MIME type.
 * @param existingDisposition - Optional caller- or source-provided `Content-Disposition`.
 * @returns Safe `Content-Disposition` header value, or `undefined` when inline preview is safe.
 */
export function resolveSafeContentDisposition(
  mimeType: string,
  existingDisposition?: string,
): string | undefined {
  if (isSafeInlinePreviewMimeType(normalizeMimeType(mimeType))) {
    return existingDisposition;
  }
  return existingDisposition && isAttachmentDisposition(existingDisposition)
    ? existingDisposition
    : "attachment";
}
