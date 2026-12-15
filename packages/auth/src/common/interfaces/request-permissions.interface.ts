/**
 * Shared permission snapshot for one request identity.
 * @internal
 */
export interface RequestPermissions {
  readonly user: readonly string[];
  readonly workspace: readonly string[];
  /** Ceiling for API key delegation, or null for sessions and unrestricted keys. */
  readonly apiKey: readonly string[] | null;
}
