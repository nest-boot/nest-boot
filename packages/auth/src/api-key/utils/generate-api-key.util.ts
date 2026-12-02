import { randomBytes } from "node:crypto";

import { BadRequestException } from "@nestjs/common";

/**
 * Generates a credential with a validated public prefix.
 * @param prefix - Prefix prepended to the generated API key.
 * @returns Random API key with the requested prefix.
 * @internal
 */
export function generateApiKey(prefix: string): string {
  if (
    prefix.length > 32 ||
    !/^[a-z]/u.test(prefix) ||
    /[^a-z0-9_-]/u.test(prefix)
  ) {
    throw new BadRequestException(
      "API key prefix must contain 1–32 lowercase letters, digits, underscores, or hyphens and start with a lowercase letter",
    );
  }
  return `${prefix}${randomBytes(48).toString("base64url")}`;
}
