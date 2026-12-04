import type { ExecutionContext } from "@nestjs/common";

import type { AuthAbility } from "../auth.ability.js";

/**
 * Predicate evaluated by `@GuardAuthorize` inside a NestJS Guard with the active {@link AuthAbility} and {@link ExecutionContext}.
 */
export type GuardAuthorizePredicate = (
  context: { readonly ability: AuthAbility },
  executionContext: ExecutionContext,
) => boolean | Promise<boolean>;
