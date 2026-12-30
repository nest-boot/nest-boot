import type { JobHeaders } from "@nest-boot/queue";

/**
 * Selects the identity headers independently of locale and other metadata.
 * @param headers - Submission headers.
 * @returns Authorization fields, or undefined for a plain job.
 */
export function jobAuthorizationHeaders(
  headers: JobHeaders,
): JobHeaders | undefined {
  const entries = Object.entries(headers).filter(([key]) =>
    key.startsWith("auth-"),
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}
