import { DEFAULT_CREDIT_SCALE } from "../billing.constants.js";

/**
 * Converts a display Credit amount into atomic `BIGINT` storage units at the configured scale.
 * Passing a `bigint` returns it unchanged as an already-atomic amount.
 * @param amount - Display credit value (`number` or decimal `string`) or raw atomic `bigint`.
 * @param scale - Decimal precision scale (defaults to `6`).
 * @returns Exact atomic `bigint` credit amount.
 * @throws {RangeError} When `scale` is invalid or `amount` cannot be parsed cleanly.
 */
export function toAtomicCredits(
  amount: number | string | bigint,
  scale: number = DEFAULT_CREDIT_SCALE,
): bigint {
  if (typeof amount === "bigint") {
    return amount;
  }
  if (!Number.isInteger(scale) || scale < 0 || scale > 18) {
    throw new RangeError(
      `Credit scale must be an integer between 0 and 18; received ${String(scale)}.`,
    );
  }

  const raw =
    typeof amount === "number"
      ? (() => {
          if (!Number.isFinite(amount)) {
            throw new RangeError("Credit amount must be a finite number.");
          }
          return amount.toFixed(scale);
        })()
      : amount.trim();

  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) {
    throw new RangeError(`Invalid credit amount "${String(amount)}".`);
  }

  const sign = match[1] === "-" ? -1n : 1n;
  const whole = BigInt(match[2]);
  const fractionRaw = match[3] ?? "";

  if (scale === 0) {
    if (fractionRaw.replace(/0/g, "").length > 0) {
      throw new RangeError(
        `Fractional credit amount "${String(amount)}" is not allowed when scale is 0.`,
      );
    }
    return sign * whole;
  }

  const multiplier = 10n ** BigInt(scale);
  const padded = fractionRaw.slice(0, scale).padEnd(scale, "0");
  const remainderDigit =
    fractionRaw.length > scale ? Number(fractionRaw[scale]) : 0;
  const roundedFraction = BigInt(padded) + (remainderDigit >= 5 ? 1n : 0n);

  return sign * (whole * multiplier + roundedFraction);
}
