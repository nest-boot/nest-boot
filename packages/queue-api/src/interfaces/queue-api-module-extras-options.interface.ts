/** Configuration options for {@link QueueApiModule}. */
export interface QueueApiModuleExtrasOptions {
  /**
   * Additional class decorators applied to `JobResolver`, defaulting to `[]`.
   *
   * Supports metadata decorators (such as `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: readonly ClassDecorator[];
}
