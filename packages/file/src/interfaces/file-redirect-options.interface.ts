/** Runtime settings for signed file download links. */
export interface FileRedirectOptions {
  /** Public base URL, optionally including a path prefix, serving the redirect route. Defaults to root-relative links. */
  baseURL?: string;

  /** Download token lifetime in seconds. Defaults to 86,400 (one day). */
  expiresIn?: number;
}
