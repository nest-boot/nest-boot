/**
 * Parses a human-readable currency display string (such as `"9.99"` USD or `"1000"` JPY)
 * into ISO 4217 minor units serialized as an integer string.
 * @param displayAmount - Decimal display string reported by a payment provider.
 * @param currency - ISO 4217 currency code (such as `"USD"`, `"JPY"`, `"KWD"`).
 * @returns Minor currency units as a base-10 integer string (for example `"999"` for `"9.99"` USD).
 * @throws {RangeError} When `displayAmount` is not a valid decimal number.
 */
export function parseCurrencyMinorUnits(
  displayAmount: string,
  currency: string,
): string {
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

  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(displayAmount.trim());
  if (!match) {
    throw new RangeError(
      `Invalid currency display amount "${displayAmount}" for currency "${currency}".`,
    );
  }

  const sign = match[1] === "-" ? -1n : 1n;
  const whole = BigInt(match[2]);
  const fractionRaw = match[3] ?? "";
  if (digits === 0) {
    return (sign * whole).toString();
  }

  const multiplier = 10n ** BigInt(digits);
  const padded = fractionRaw.slice(0, digits).padEnd(digits, "0");
  const remainderDigit =
    fractionRaw.length > digits ? Number(fractionRaw[digits]) : 0;
  const fraction = BigInt(padded) + (remainderDigit >= 5 ? 1n : 0n);

  return (sign * (whole * multiplier + fraction)).toString();
}
