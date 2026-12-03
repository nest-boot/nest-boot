import type { ResolvedHostAddress } from "../interfaces/resolved-host-address.interface.js";

/** Function signature used to resolve a hostname to all IP addresses. */
export type HostLookupFn = (hostname: string) => Promise<ResolvedHostAddress[]>;
