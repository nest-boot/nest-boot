import { isIP } from "node:net";

import {
  BadRequestException,
  HttpException,
  ServiceUnavailableException,
} from "@nestjs/common";

import type { CompiledSsrfPolicy } from "../interfaces/compiled-ssrf-policy.interface.js";
import type { ResolvedHostAddress } from "../interfaces/resolved-host-address.interface.js";
import type { HostLookupFn } from "../types/host-lookup-fn.type.js";
import { isPrivateOrReservedIp } from "./is-private-or-reserved-ip.util.js";
import { raceWithAbort } from "./race-with-abort.util.js";
import { throwIfSignalAborted } from "./throw-if-signal-aborted.util.js";

/**
 * Resolves a hostname with deadline/abort cancellation and enforces the active SSRF policy on all returned IPs.
 * @param hostname - URL hostname (IPv6 literals may include brackets).
 * @param lookupFn - DNS lookup implementation.
 * @param ssrfPolicy - Precompiled SSRF policy.
 * @param signal - Effective deadline and cancellation signal.
 * @param timeoutError - Error used when the fetch deadline expires.
 * @returns Non-empty list of validated IP addresses and families to pin on the socket.
 */
export async function resolveTargetAddress(
  hostname: string,
  lookupFn: HostLookupFn,
  ssrfPolicy: CompiledSsrfPolicy,
  signal: AbortSignal,
  timeoutError: HttpException,
): Promise<ResolvedHostAddress[]> {
  throwIfSignalAborted(signal, timeoutError);

  const bareHost =
    hostname.startsWith("[") && hostname.endsWith("]")
      ? hostname.slice(1, -1)
      : hostname;
  const skipPrivateCheck =
    !ssrfPolicy.enabled || ssrfPolicy.isAllowedHost(bareHost);
  const directFamily = isIP(bareHost);
  if (directFamily !== 0) {
    if (!skipPrivateCheck && isPrivateOrReservedIp(bareHost)) {
      throw new BadRequestException(
        "External URL resolves to a disallowed network address",
      );
    }
    return [{ address: bareHost, family: directFamily }];
  }

  let records: ResolvedHostAddress[];
  try {
    records = await raceWithAbort(lookupFn(bareHost), signal, timeoutError);
  } catch (error) {
    if (error instanceof HttpException) {
      throw error;
    }
    throw new ServiceUnavailableException(
      "Unable to resolve external file hostname",
    );
  }

  if (
    records.length === 0 ||
    (!skipPrivateCheck &&
      records.some((record) => isPrivateOrReservedIp(record.address)))
  ) {
    throw new BadRequestException(
      "External URL resolves to a disallowed network address",
    );
  }

  return records;
}
