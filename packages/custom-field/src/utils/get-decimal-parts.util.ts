/**
 * @param text - Submitted JSON number.
 * @returns Significant digits and their power of ten, or null for invalid syntax.
 */
export function getDecimalParts(text: string) {
  const match = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match) {
    return null;
  }
  const [, sign, integer, fraction = "", exponent = "0"] = match;
  const digits = (integer + fraction).replace(/^0+/, "");
  if (!digits) {
    return { coefficient: "0", exponent: 0 };
  }
  let end = digits.length;
  while (digits[end - 1] === "0") {
    end--;
  }
  return {
    coefficient: sign + digits.slice(0, end),
    exponent: Number(exponent) - fraction.length + (digits.length - end),
  };
}
