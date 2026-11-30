/**
 * @param text - A number submitted as JSON text.
 * @param decimalPlaces - Maximum fractional digits after applying the exponent.
 * @returns Whether the exact decimal spelling fits the field's scale.
 */
export function isNumericFieldText(text: string, decimalPlaces: number) {
  const match = /^-?(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match) {
    return false;
  }
  const [, integer, fraction = "", exponent = "0"] = match;
  const digits = integer + fraction;
  let end = digits.length;
  while (end > 0 && digits[end - 1] === "0") {
    end--;
  }
  // Zero has no fractional digits, regardless of its exponent.
  const trailingZeros = digits.length - end;
  return (
    end === 0 ||
    fraction.length - trailingZeros - Number(exponent) <= decimalPlaces
  );
}
