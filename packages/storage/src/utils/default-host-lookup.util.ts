import { lookup as dnsLookup } from "node:dns/promises";

import type { ResolvedHostAddress } from "../interfaces/resolved-host-address.interface.js";

/**
 * Default DNS lookup wrapper returning all resolved host addresses.
 * @param hostname - Hostname to resolve.
 * @returns Resolved IP records.
 */
export async function defaultHostLookup(
  hostname: string,
): Promise<ResolvedHostAddress[]> {
  return await dnsLookup(hostname, { all: true, order: "verbatim" });
}
