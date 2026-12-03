import { expandIpv6Groups } from "./expand-ipv-6-groups.util.js";
import { isDisallowedIpv4 } from "./is-disallowed-ipv-4.util.js";

/**
 * Checks whether an IPv6 address falls inside loopback, unique-local, link-local, site-local, multicast, NAT64, 6to4, Teredo, or mapped-private blocks.
 * @param ip - Validated IPv6 string.
 * @returns True when disallowed.
 */
export function isDisallowedIpv6(ip: string): boolean {
  const groups = expandIpv6Groups(ip);
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] =
    groups;

  const allZeroPrefix =
    g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;
  if (allZeroPrefix && g5 === 0) {
    return true;
  }
  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) {
    return true;
  }
  if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0x0001) {
    return true;
  }
  if (
    (allZeroPrefix && g5 === 0xffff) ||
    (g0 === 0x0064 &&
      g1 === 0xff9b &&
      g2 === 0 &&
      g3 === 0 &&
      g4 === 0 &&
      g5 === 0)
  ) {
    const mappedIpv4 = `${String(g6 >> 8)}.${String(g6 & 0xff)}.${String(g7 >> 8)}.${String(g7 & 0xff)}`;
    return isDisallowedIpv4(mappedIpv4);
  }
  if (g0 === 0x2002) {
    const embedded6to4 = `${String(g1 >> 8)}.${String(g1 & 0xff)}.${String(g2 >> 8)}.${String(g2 & 0xff)}`;
    return isDisallowedIpv4(embedded6to4);
  }

  return (
    (g0 & 0xfe00) === 0xfc00 ||
    (g0 & 0xffc0) === 0xfe80 ||
    (g0 & 0xffc0) === 0xfec0 ||
    (g0 & 0xff00) === 0xff00 ||
    (g0 === 0x2001 &&
      (g1 === 0x0000 || (g1 === 0x0002 && g2 === 0) || g1 === 0x0db8))
  );
}
