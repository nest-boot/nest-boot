/** Options for the temporary upload mutation on FileModule. */
export interface FileGraphQLOptions {
  /**
   * Class decorators applied to the temporary file upload resolver, defaulting to `[]`.
   *
   * Supports both metadata decorators (such as `Public()`, `Can()`, or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];
}
