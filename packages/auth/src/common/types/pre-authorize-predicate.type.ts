import type { AuthAbility } from "../auth.ability.js";

/** Predicate evaluated before a `@PreAuthorize`-protected method or primitive executes. */
export type PreAuthorizePredicate<
  TArgs extends unknown[] = unknown[],
  TThis = unknown,
> = (
  this: TThis,
  ability: AuthAbility,
  ...args: TArgs
) => boolean | PromiseLike<boolean>;
