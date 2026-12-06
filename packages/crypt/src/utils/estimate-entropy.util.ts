/**
 * Estimates the entropy of a string in bits.
 * This is a simple approximation that helps detect low-entropy secrets.
 * @param str - The string to estimate entropy for
 * @returns The estimated entropy in bits
 */
export function estimateEntropy(str: string): number {
  const unique = new Set(str).size;
  if (unique <= 1) {
    return 0;
  }
  return str.length * Math.log2(unique);
}
