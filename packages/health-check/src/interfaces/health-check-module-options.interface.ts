/** Configuration options for {@link HealthCheckModule}. */
export interface HealthCheckModuleOptions {
  /** Whether to expose the health check endpoint and run indicators, defaulting to `true`. */
  enabled?: boolean;

  /** HTTP route path, defaulting to `"/health"`. */
  path?: string;

  /**
   * Class decorators applied to the health check controller, defaulting to `[Public()]`.
   *
   * Supports both metadata decorators (such as `Public()` or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];
}
