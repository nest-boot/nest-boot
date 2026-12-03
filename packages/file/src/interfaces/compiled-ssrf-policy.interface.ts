/** Precompiled SSRF policy evaluated on each outbound request and redirect hop. */
export interface CompiledSsrfPolicy {
  /** Whether private, loopback, link-local, and reserved IP blocking is active. */
  enabled: boolean;
  /** Returns true when a bare hostname or IP literal matches `ssrf.allowedHosts`. */
  isAllowedHost: (bareHostname: string) => boolean;
}
