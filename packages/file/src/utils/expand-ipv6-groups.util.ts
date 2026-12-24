/**
 * Expands a valid IPv6 literal (including `::` and embedded IPv4 suffixes) into eight 16-bit integers.
 * @param ip - Validated IPv6 literal.
 * @returns Eight 16-bit group values.
 */
export function expandIpv6Groups(ip: string): number[] {
  let normalized = ip.toLowerCase();
  const lastColon = normalized.lastIndexOf(":");
  const tail = normalized.slice(lastColon + 1);
  if (tail.includes(".")) {
    const [a = 0, b = 0, c = 0, d = 0] = tail.split(".").map(Number);
    const high = ((a << 8) | b).toString(16);
    const low = ((c << 8) | d).toString(16);
    normalized = `${normalized.slice(0, lastColon)}:${high}:${low}`;
  }

  const [headPart = "", tailPart] = normalized.split("::");
  const head = headPart
    ? headPart.split(":").map((part) => parseInt(part, 16))
    : [];
  if (tailPart === undefined) {
    return head;
  }
  const tailGroups = tailPart
    ? tailPart.split(":").map((part) => parseInt(part, 16))
    : [];
  const missing = 8 - head.length - tailGroups.length;
  return [...head, ...Array.from({ length: missing }, () => 0), ...tailGroups];
}
