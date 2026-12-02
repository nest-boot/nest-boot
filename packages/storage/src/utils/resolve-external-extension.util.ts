import { extname } from "node:path";

import mimeTypes from "mime-types";

import { isValidPathSegment } from "./is-valid-path-segment.util.js";
import { resolveUploadExtension } from "./resolve-upload-extension.util.js";

/**
 * Resolves the file extension for a fetched external file.
 * @param contentType - Resolved MIME type.
 * @param pathname - Final URL pathname.
 * @param explicitExtension - Optional caller-provided extension override.
 * @returns Sanitized file extension without a leading dot.
 */
export function resolveExternalExtension(
  contentType: string,
  pathname: string,
  explicitExtension?: string,
): string {
  if (explicitExtension !== undefined) {
    return resolveUploadExtension(contentType, explicitExtension);
  }
  if (contentType !== "application/octet-stream") {
    const inferred = mimeTypes.extension(contentType);
    if (inferred !== false && isValidPathSegment(inferred)) {
      return inferred;
    }
  }
  const urlExt = extname(pathname).replace(/^\.+/, "");
  return urlExt && isValidPathSegment(urlExt) ? urlExt : "bin";
}
