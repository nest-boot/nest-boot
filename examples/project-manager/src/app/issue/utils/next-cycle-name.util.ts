export const numberedCyclePattern = /^(.+[ -])(\d+)$/u;

/**
 * Continues a numbered cycle series, preserving custom names and zero padding.
 * @param previous - Last name in the series.
 * @param existing - Name already assigned to the candidate period.
 * @returns The next name, or null to leave this period alone.
 */
export function nextCycleName(
  previous: string | null,
  existing: string | null = null,
): string | null {
  const match = previous?.match(numberedCyclePattern);
  if (
    !match ||
    (existing && numberedCyclePattern.exec(existing)?.[1] !== match[1])
  ) {
    return null;
  }
  const [, prefix, digits] = match;
  const name =
    prefix + (BigInt(digits) + 1n).toString().padStart(digits.length, '0');
  return name.length <= 120 ? name : null;
}
