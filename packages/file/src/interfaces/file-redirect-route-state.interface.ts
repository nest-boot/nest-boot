/** Resolved synchronous mount state for `FileRedirectController`. */
export interface FileRedirectRouteState {
  /** Whether the redirect controller and signed download links are enabled. */
  enabled: boolean;

  /** Normalized download route path without leading or trailing slashes. */
  path: string;
}
