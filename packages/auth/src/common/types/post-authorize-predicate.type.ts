import type { AuthAbility } from "../auth.ability.js";

/** Predicate evaluated after a `@PostAuthorize`-protected method resolves its return value. */
export type PostAuthorizePredicate<
  TResult = unknown,
  TArgs extends unknown[] = unknown[],
  TThis = unknown,
> = (
  this: TThis,
  ability: AuthAbility,
  result: TResult,
  ...args: TArgs
) => boolean | PromiseLike<boolean>;
