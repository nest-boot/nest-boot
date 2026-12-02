/** Options for the temporary upload mutation on StorageModule. */
export interface StorageGraphQLOptions {
  /**
   * Class decorators applied to the temporary file upload resolver, defaulting to `[]`.
   *
   * Supports both metadata decorators (such as `Public()`, `Can()`, or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];
}
