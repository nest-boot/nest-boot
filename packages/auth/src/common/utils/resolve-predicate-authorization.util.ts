import { isPromise } from "node:util/types";

import { ForbiddenException } from "@nestjs/common";

import { getAuthAbility } from "./get-auth-ability.util.js";
import { rejectOrThrow } from "./reject-or-throw.util.js";

const FORBIDDEN_MESSAGE = "You are not allowed to access this resource";

/**
 * Resolves a sync or async authorization predicate result, re-verifying the active ability
 * after async predicates settle, throwing `ForbiddenException` on denial, and invoking `onAllowed` on pass.
 * @param allowed - Predicate return value (`boolean` or `Promise<boolean>`).
 * @param onAllowed - Callback invoked when authorization succeeds.
 * @param isAsync - When `true`, synchronous denials return a rejected Promise instead of throwing.
 * @returns Result of `onAllowed()` (wrapped in a Promise when `allowed` is asynchronous).
 */
export function resolvePredicateAuthorization<TResult>(
  allowed: boolean | Promise<boolean>,
  onAllowed: () => TResult,
  isAsync = false,
): TResult | Promise<Awaited<TResult>> {
  if (isPromise(allowed)) {
    return allowed.then((ok) => {
      // Ensure the active ability was not revoked while the async predicate was pending.
      getAuthAbility();
      if (!ok) {
        throw new ForbiddenException(FORBIDDEN_MESSAGE);
      }
      return onAllowed();
    }) as Promise<Awaited<TResult>>;
  }

  if (!allowed) {
    return rejectOrThrow(isAsync, new ForbiddenException(FORBIDDEN_MESSAGE));
  }

  return onAllowed();
}
