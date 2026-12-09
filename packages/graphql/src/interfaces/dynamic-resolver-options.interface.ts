import type { Type } from "@nestjs/common";

/**
 * Registration resolved for a dynamic GraphQL resolver.
 * @template TResolver - The resolver whose handlers are configured.
 */
export interface DynamicResolverOptions<TResolver extends object = object> {
  /** Expose this resolver in the current application. Defaults to true. */
  enabled?: boolean;

  /**
   * Class decorators applied to the generated resolver subclass,
   * including metadata decorators (`Public()`, `SkipThrottle()`) and
   * Nest enhancers (`UseGuards()`, `UseInterceptors()`, `UsePipes()`, `UseFilters()`).
   *
   * Each decorator must mutate metadata on the provided `target` constructor in place and
   * return `undefined` or `target`; returning a replacement constructor is rejected at startup.
   */
  decorators?: ClassDecorator[];

  /** Defines additional decorated handlers using the current application's registration data. */
  extend?: (base: Type<TResolver>) => Type<TResolver>;
}
