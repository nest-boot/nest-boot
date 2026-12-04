import type { AuthAbility } from "../auth.ability.js";

/** Context passed as the first argument to `@PreAuthorize` and `@PostAuthorize` predicates. */
export interface AuthPredicateContext<TInstance = unknown> {
  /** Active CASL ability for the current request context. */
  readonly ability: AuthAbility;
  /** Decorated class instance on which the method or primitive is invoked. */
  readonly instance: TInstance;
}
