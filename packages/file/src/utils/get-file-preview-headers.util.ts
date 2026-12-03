import { isSafeInlinePreviewMimeType } from "../constants/storage.constants.js";
import { normalizeMimeType } from "./normalize-mime-type.util.js";

/**
 * Builds the S3 response overrides shared by temporary and permanent file previews.
 * @param mimeType - Recorded media type, possibly absent on older download tokens.
 * @returns A content type and disposition suitable for the presigned GET request.
 */
export function getFilePreviewHeaders(mimeType: unknown) {
  const type = typeof mimeType === "string" ? normalizeMimeType(mimeType) : "";
  const contentType =
    /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(type)
      ? type
      : "application/octet-stream";
  return {
    ResponseContentType: contentType,
    ResponseContentDisposition: isSafeInlinePreviewMimeType(contentType)
      ? "inline"
      : "attachment",
  };
}
