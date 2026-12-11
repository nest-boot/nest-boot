/** Synchronous HTTP endpoint options for {@link MetricsModule}. */
export interface MetricsControllerOptions {
  /** HTTP route path, defaulting to `"/metrics"`. */
  path?: string;

  /**
   * Class decorators applied to the metrics controller, defaulting to `[]`.
   *
   * Supports both metadata decorators (such as `Public()` or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: readonly ClassDecorator[];
}
