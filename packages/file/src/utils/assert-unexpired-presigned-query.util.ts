import { BadRequestException } from "@nestjs/common";

import { isValidLifetimeSeconds } from "./is-valid-lifetime-seconds.util.js";
import { parseAmzIsoBasicDate } from "./parse-amz-iso-basic-date.util.js";

const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * Validates that a candidate `resourceUrl` carries non-empty, unexpired SigV4 query parameters.
 * @param parsed - Parsed candidate `resourceUrl`.
 */
export function assertUnexpiredPresignedQuery(parsed: URL): void {
  const amzDate = parsed.searchParams.get("X-Amz-Date");
  const amzExpires = parsed.searchParams.get("X-Amz-Expires");
  const signature = parsed.searchParams.get("X-Amz-Signature");
  const signedAtMs = amzDate ? parseAmzIsoBasicDate(amzDate) : Number.NaN;
  const expiresIn = Number(amzExpires);
  const now = Date.now();

  if (
    !signature?.trim() ||
    !Number.isFinite(signedAtMs) ||
    !isValidLifetimeSeconds(expiresIn) ||
    signedAtMs > now + MAX_CLOCK_SKEW_MS ||
    signedAtMs + expiresIn * 1000 <= now
  ) {
    throw new BadRequestException("Invalid or expired temporary file URL");
  }
}
