/** Configures the signed links and the HTTP redirect to S3. */
export interface FileRedirectOptions {
  /** Mounts the download route and allows link signing. Defaults to true. */
  enabled?: boolean;

  /** Static route path under the Nest global prefix. Defaults to `/files`. */
  path?: string;

  /** Public base URL, optionally including a path prefix, serving the redirect route. Defaults to root-relative links. */
  baseURL?: string;

  /** Download token lifetime in seconds. Defaults to 86,400 (one day). */
  expiresIn?: number;

  /**
   * Class decorators applied to the file redirect controller, defaulting to `[Public()]`.
   *
   * Supports both metadata decorators (such as `Public()` or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];

  /** Overrides the response content type. Return null to disallow an object key. */
  resolveContentType?: (key: string) => string | null;
}
