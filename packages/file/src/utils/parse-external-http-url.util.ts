import { BadRequestException } from "@nestjs/common";

/**
 * Parses and validates an external HTTP(S) URL without embedded credentials or leaked base URLs.
 * @param rawUrl - Candidate URL or redirect `Location` string.
 * @param baseUrl - Optional redirect base URL.
 * @returns Parsed URL instance.
 */
export function parseExternalHttpUrl(rawUrl: string, baseUrl?: URL): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, baseUrl);
  } catch {
    throw new BadRequestException("Invalid file source URL");
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username ||
    parsed.password
  ) {
    throw new BadRequestException("Invalid file source URL");
  }

  return parsed;
}
