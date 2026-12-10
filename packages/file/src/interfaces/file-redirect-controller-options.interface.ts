/** Synchronous controller mount options for `FileRedirectController`. */
export interface FileRedirectControllerOptions {
  /** Static route path under the Nest global prefix. Defaults to `"files"`. */
  path?: string;

  /**
   * Class decorators applied to the file redirect controller, defaulting to `[Public()]`.
   *
   * Supports both metadata decorators (such as `Public()` or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: readonly ClassDecorator[];
}
