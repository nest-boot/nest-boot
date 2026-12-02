import { isIP } from "node:net";

import { isDisallowedIpv4 } from "./is-disallowed-ipv-4.util.js";
import { isDisallowedIpv6 } from "./is-disallowed-ipv-6.util.js";

/**
 * Checks whether an IPv4 or IPv6 literal belongs to a loopback, private, link-local, or reserved range.
 * @param address - IPv4 or IPv6 address string.
 * @returns True when outbound SSRF policy forbids connecting to the address.
 */
export function isPrivateOrReservedIp(address: string): boolean {
  const zoneStripped = address.split("%", 1)[0] ?? address;
  const family = isIP(zoneStripped);
  if (family === 4) {
    return isDisallowedIpv4(zoneStripped);
  }
  if (family === 6) {
    return isDisallowedIpv6(zoneStripped);
  }
  return true;
}
