/**
 * Normalizes a MIME type string by stripping parameters and lowercasing.
 * @param mimeType - Raw MIME type string.
 * @returns Normalized `type/subtype` string.
 */
export function normalizeMimeType(mimeType: string): string {
  return (mimeType.split(";", 1)[0] ?? "").trim().toLowerCase();
}
