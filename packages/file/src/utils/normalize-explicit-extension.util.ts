import { BadRequestException } from "@nestjs/common";

import { isValidPathSegment } from "./is-valid-path-segment.util.js";

/**
 * Validates and normalizes an explicit file extension override (stripping leading dots).
 * @param explicitExtension - Raw extension string provided by the caller.
 * @returns Validated extension without leading dots.
 */
export function normalizeExplicitExtension(explicitExtension: string): string {
  if (typeof explicitExtension !== "string") {
    throw new BadRequestException("Invalid file extension");
  }
  const normalized = explicitExtension.replace(/^\.+/, "");
  if (!normalized || !isValidPathSegment(normalized)) {
    throw new BadRequestException("Invalid file extension");
  }
  return normalized;
}
