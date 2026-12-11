/** Synchronous HTTP endpoint options for the JWKS controller. */
export interface JwtModuleExtrasOptions {
  /** HTTP route path, defaulting to `/.well-known/jwks.json`. */
  path?: string;

  /**
   * Class decorators applied to the JWKS controller, defaulting to `[Public()]`.
   *
   * Supports both metadata decorators (such as `Public()` or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: readonly ClassDecorator[];
}
