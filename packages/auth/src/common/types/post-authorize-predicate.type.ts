import type { AuthPredicateContext } from "../interfaces/auth-predicate-context.interface.js";

/** Predicate evaluated after a `@PostAuthorize`-protected method resolves its return value. */
export type PostAuthorizePredicate<
  TResult = unknown,
  TArgs extends unknown[] = unknown[],
  TInstance = unknown,
> = (
  context: AuthPredicateContext<TInstance>,
  result: TResult,
  ...args: TArgs
) => boolean | Promise<boolean>;
