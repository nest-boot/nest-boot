/**
 * Formats integer ISO 4217 minor currency units (such as `1999n` USD cents or `3000n` JPY)
 * into a plain decimal display string (`"19.99"` or `"3000"`).
 * @param minorUnits - Non-negative integer minor currency units (`bigint`, `number`, or base-10 integer string).
 * @param currency - ISO 4217 currency code (such as `"USD"`, `"JPY"`, `"KWD"`).
 * @returns Plain decimal string matching the currency's fraction digits.
 * @throws {RangeError} When `minorUnits` is negative or not an integer.
 */
export function formatCurrencyMinorUnits(
  minorUnits: bigint | number | string,
  currency: string,
): string {
  let atomic: bigint;
  if (typeof minorUnits === "bigint") {
    atomic = minorUnits;
  } else if (typeof minorUnits === "number") {
    if (!Number.isInteger(minorUnits)) {
      throw new RangeError(
        `Minor currency units must be an integer; received ${String(minorUnits)}.`,
      );
    }
    atomic = BigInt(minorUnits);
  } else {
    const trimmed = minorUnits.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new RangeError(
        `Minor currency units string must be a non-negative integer; received "${minorUnits}".`,
      );
    }
    atomic = BigInt(trimmed);
  }

  if (atomic < 0n) {
    throw new RangeError("Minor currency units cannot be negative.");
  }

  let digits = 2;
  try {
    const resolved = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.trim().toUpperCase(),
    }).resolvedOptions();
    if (typeof resolved.maximumFractionDigits === "number") {
      digits = resolved.maximumFractionDigits;
    }
  } catch {
    digits = 2;
  }

  if (digits === 0) {
    return atomic.toString();
  }

  const divisor = 10n ** BigInt(digits);
  const whole = atomic / divisor;
  const fraction = (atomic % divisor).toString().padStart(digits, "0");
  return `${whole.toString()}.${fraction}`;
}
