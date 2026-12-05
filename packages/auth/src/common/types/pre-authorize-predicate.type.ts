import type { AuthPredicateContext } from "../interfaces/auth-predicate-context.interface.js";

/** Predicate evaluated before a `@PreAuthorize`-protected method or primitive executes. */
export type PreAuthorizePredicate<
  TArgs extends unknown[] = unknown[],
  TInstance = unknown,
> = (
  context: AuthPredicateContext<TInstance>,
  ...args: TArgs
) => boolean | Promise<boolean>;
