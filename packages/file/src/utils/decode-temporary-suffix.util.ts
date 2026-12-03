import { BadRequestException } from "@nestjs/common";

import { TEMPORARY_DIRECTORY } from "../constants/storage.constants.js";
import { isTemporaryFileKey } from "./is-temporary-file-key.util.js";

/**
 * Decodes and validates the object suffix beneath `tmp/` from a matched S3 URL.
 * @param encodedSuffix - Percent-encoded path suffix after `.../tmp/`.
 * @returns Validated `tmp/<segments>` storage key.
 */
export function decodeTemporarySuffix(encodedSuffix: string): string {
  if (!encodedSuffix || encodedSuffix.includes("/")) {
    throw new BadRequestException("Invalid file source URL");
  }

  let filename: string;
  try {
    filename = decodeURIComponent(encodedSuffix);
  } catch {
    throw new BadRequestException("Invalid file source URL");
  }

  const key = `${TEMPORARY_DIRECTORY}/${filename}`;
  if (!isTemporaryFileKey(key)) {
    throw new BadRequestException("Invalid file source URL");
  }

  return key;
}
