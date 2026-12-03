/**
 * Parses an AWS SigV4 basic ISO-8601 timestamp (`YYYYMMDDTHHMMSSZ`) into epoch milliseconds.
 * @param value - Raw `X-Amz-Date` query value.
 * @returns Epoch timestamp in milliseconds, or `NaN` when malformed.
 */
export function parseAmzIsoBasicDate(value: string): number {
  const match =
    /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value) ?? undefined;
  if (!match) {
    return Number.NaN;
  }
  return Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  );
}
