/** Configuration options for {@link StorageGraphQLModule}. */
export interface StorageGraphQLModuleOptions {
  /**
   * Class decorators applied to the temporary file upload resolver, defaulting to `[]`.
   *
   * Supports both metadata decorators (such as `Public()`, `Can()`, or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];
}
