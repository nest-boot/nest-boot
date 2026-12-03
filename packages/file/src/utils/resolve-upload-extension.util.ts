import { BadRequestException } from "@nestjs/common";
import mimeTypes from "mime-types";

import { isValidPathSegment } from "./is-valid-path-segment.util.js";

/**
 * Resolves and validates the file extension for server-side uploads.
 * @param contentType - MIME type supplied by the caller.
 * @param explicitExtension - Optional caller-provided extension.
 * @returns Sanitized file extension without a leading dot.
 */
export function resolveUploadExtension(
  contentType: string,
  explicitExtension?: string,
): string {
  if (typeof contentType !== "string" || !contentType.trim()) {
    throw new BadRequestException("Storage upload contentType is required");
  }

  const inferred = mimeTypes.extension(contentType);
  const normalizedExplicit = explicitExtension?.replace(/^\.+/, "");
  const extension =
    explicitExtension !== undefined
      ? normalizedExplicit
      : inferred !== false
        ? inferred
        : "bin";

  if (!extension || !isValidPathSegment(extension)) {
    throw new BadRequestException("Invalid file extension");
  }

  return extension;
}
