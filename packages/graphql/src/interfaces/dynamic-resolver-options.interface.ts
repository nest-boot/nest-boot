/** Decorator configuration resolved for a dynamic GraphQL resolver. */
export interface DynamicResolverOptions {
  /**
   * Class decorators applied to the generated resolver subclass,
   * including authorization/metadata decorators (`Public()`, `PreAuthorize()`, `SkipThrottle()`) and
   * Nest enhancers (`UseGuards()`, `UseInterceptors()`, `UsePipes()`, `UseFilters()`).
   *
   * Each decorator must mutate metadata on the provided `target` constructor in place and
   * return `undefined` or `target`; returning a replacement constructor is rejected at startup.
   */
  decorators?: ClassDecorator[];
}
