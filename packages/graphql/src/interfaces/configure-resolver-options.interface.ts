/** Synchronous configuration applied to an isolated NestJS GraphQL resolver subclass. */
export interface ConfigureResolverOptions {
  /**
   * Optional class decorators applied to the configured resolver subclass,
   * including metadata decorators (`Public()`, `SkipThrottle()`) and Nest
   * enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   *
   * Decorators must decorate the class in place (returning `undefined` or `target`);
   * returning a replacement constructor throws immediately.
   */
  decorators?: readonly ClassDecorator[];
}
