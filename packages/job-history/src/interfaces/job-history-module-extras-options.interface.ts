/** Configuration options for {@link JobHistoryModule}. */
export interface JobHistoryModuleExtrasOptions {
  /**
   * Additional class decorators applied to the job history resolvers, defaulting to `[]`.
   *
   * Supports metadata decorators (such as `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: readonly ClassDecorator[];
}
