/** Synchronous configuration applied to an isolated NestJS controller subclass. */
export interface ConfigureControllerOptions {
  /** Optional route path(s) applied to the configured controller subclass. */
  path?: string | string[];

  /**
   * Optional class decorators applied to the configured controller subclass,
   * including metadata decorators (`Public()`, `SkipThrottle()`) and Nest
   * enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   *
   * Decorators must decorate the class in place (returning `undefined` or `target`);
   * returning a replacement constructor throws immediately.
   */
  decorators?: readonly ClassDecorator[];
}
