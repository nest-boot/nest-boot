import { DEFAULT_CREDIT_SCALE } from "../billing.constants.js";

/**
 * Formats an atomic `BIGINT` credit amount into a trimmed human-readable decimal string.
 * @param atomicAmount - Atomic credit units stored in the ledger.
 * @param scale - Decimal precision scale (defaults to `6`).
 * @returns Decimal string representation without trailing fractional zeros (for example `"1250"` or `"12.5"`).
 * @throws {RangeError} When `scale` is outside `0..18`.
 */
export function formatAtomicCredits(
  atomicAmount: bigint,
  scale: number = DEFAULT_CREDIT_SCALE,
): string {
  if (!Number.isInteger(scale) || scale < 0 || scale > 18) {
    throw new RangeError(
      `Credit scale must be an integer between 0 and 18; received ${String(scale)}.`,
    );
  }
  if (scale === 0) {
    return atomicAmount.toString();
  }

  const negative = atomicAmount < 0n;
  const abs = negative ? -atomicAmount : atomicAmount;
  const divisor = 10n ** BigInt(scale);
  const whole = abs / divisor;
  const fraction = (abs % divisor)
    .toString()
    .padStart(scale, "0")
    .replace(/0+$/, "");

  const body =
    fraction.length > 0 ? `${whole.toString()}.${fraction}` : whole.toString();
  return negative ? `-${body}` : body;
}
