/**
 * Returns hostname without surrounding IPv6 brackets.
 * @param hostname - Database hostname, possibly enclosed in IPv6 brackets.
 * @returns Hostname without surrounding IPv6 brackets.
 */
export function normalizeHostname(hostname: string): string {
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return hostname.slice(1, -1);
  }

  return hostname;
}
