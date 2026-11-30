import type { HostLookupFn } from "../types/host-lookup-fn.type.js";
import type { CompiledSsrfPolicy } from "./compiled-ssrf-policy.interface.js";
import type { StorageSsrfOptions } from "./storage-ssrf-options.interface.js";

/** Options for {@link fetchExternalFile}. */
export interface FetchExternalFileOptions {
  /** Maximum response body size in bytes. Defaults to 100 MiB. */
  maxFileSize?: number;
  /** Total fetch deadline in milliseconds covering DNS, redirects, and body streaming. Defaults to 30,000 ms. */
  timeout?: number;
  /** Optional upstream abort signal. */
  signal?: AbortSignal;
  /** SSRF policy configuration or precompiled policy. */
  ssrf?: StorageSsrfOptions | CompiledSsrfPolicy;
  /**
   * Optional callback invoked once final 2xx headers arrive to validate MIME type and
   * compute the exact byte-size ceiling for the response stream.
   */
  resolveMaxFileSize?: (metadata: {
    contentType?: string;
    pathname: string;
  }) => number;
  /** Custom DNS resolver override used in unit tests. */
  lookupFn?: HostLookupFn;
}
