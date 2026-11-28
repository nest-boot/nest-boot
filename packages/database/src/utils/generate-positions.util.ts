import { Buffer } from "node:buffer";

const firstDigit = 33;
const radix = 94;
const halfRadix = radix / 2;
const bufferedSuffixLength = 64;

/**
 * Generates balanced Base 94 fractional indices in ASCII order.
 * @param previous - The lower key. Omit it to start at zero.
 * @param next - The upper key. Omit it to end at one.
 * @param count - The number of keys to generate. Defaults to one.
 * @returns The requested number of keys in strictly ascending order.
 */
export function generatePositions(
  previous?: string,
  next?: string,
  count = 1,
): string[] {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError("Expected a non-negative integer key count");
  }
  if (count === 0) {
    return [];
  }

  for (const key of [previous, next]) {
    if (
      key !== undefined &&
      (!key.length || key.endsWith("!") || /[^!-~]/.test(key))
    ) {
      throw new RangeError("Expected a canonical Base 94 position");
    }
  }

  const lower = previous ?? "";
  if (next !== undefined && lower >= next) {
    throw new RangeError(
      "The previous position must precede the next position",
    );
  }

  /**
   * Calculates the exact midpoint of an ordered pair of valid keys.
   * @param lower - The lower key or an empty string for zero.
   * @param next - The upper key or undefined for one.
   * @returns The canonical Base 94 midpoint.
   */
  function midpoint(lower: string, next?: string): string {
    const upper = next ?? "";
    // Shared digits stay the same at the midpoint, including implicit lower zeros.
    let prefixLength = 0;
    while (
      prefixLength < upper.length &&
      (lower[prefixLength] ?? "!") === upper[prefixLength]
    ) {
      prefixLength++;
    }

    // In Base 94, dividing by two is multiplying by 47 and shifting one place.
    // This combines addition and division in a single right-to-left pass.
    const precision = Math.max(lower.length, upper.length);
    const suffixLength = precision - prefixLength + 1;
    // Each byte is assigned before decoding. Buffering long suffixes avoids
    // allocating a string for each intermediate concatenation.
    const bytes =
      suffixLength >= bufferedSuffixLength
        ? Buffer.allocUnsafe(suffixLength)
        : undefined;
    let carry = 0;
    let suffix = "";
    for (let index = precision - 1; index >= prefixLength; index--) {
      const left =
        index < lower.length ? lower.charCodeAt(index) - firstDigit : 0;
      const right =
        index < upper.length ? upper.charCodeAt(index) - firstDigit : 0;
      const value = (left + right) * halfRadix + carry;
      const code = firstDigit + (value % radix);
      if (bytes) {
        bytes[index - prefixLength + 1] = code;
      } else if (code !== firstDigit || suffix.length > 0) {
        suffix = String.fromCharCode(code) + suffix;
      }
      carry = Math.floor(value / radix);
    }

    // A missing upper bound is 1, which contributes 47 to the leading digit.
    const leadingCode =
      firstDigit + carry + (next === undefined ? halfRadix : 0);
    const prefix = upper.slice(0, prefixLength);
    if (bytes) {
      bytes[0] = leadingCode;
      let end = bytes.length;
      while (end > 1 && bytes[end - 1] === firstDigit) {
        end--;
      }
      return prefix + bytes.toString("latin1", 0, end);
    }
    return prefix + String.fromCharCode(leadingCode) + suffix;
  }

  if (count === 1) {
    return [midpoint(lower, next)];
  }

  const keys = new Array<string>(count);
  /**
   * Fills a slice of the result array by splitting at its midpoint.
   * @param lower - The lower key for this slice.
   * @param upper - The upper key for this slice.
   * @param start - The first result index in the slice.
   * @param end - The exclusive end index in the slice.
   */
  function fill(
    lower: string,
    upper: string | undefined,
    start: number,
    end: number,
  ): void {
    if (start === end) {
      return;
    }
    const index = Math.floor((start + end) / 2);
    const key = midpoint(lower, upper);
    keys[index] = key;
    fill(lower, key, start, index);
    fill(key, upper, index + 1, end);
  }

  fill(lower, next, 0, count);
  return keys;
}
