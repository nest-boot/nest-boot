/** Synchronous controller mount options for `FileRedirectController`. */
export interface FileRedirectControllerOptions {
  /** Route prefix used in signed URLs, relative to the Nest global prefix. Defaults to `"files"`. */
  path?: string;

  /**
   * Class decorators applied to the file redirect controller, defaulting to `[Public()]`.
   *
   * Supports both metadata decorators (such as `Public()` or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: readonly ClassDecorator[];
}
