import { isPromise } from "node:util/types";

import { type AuthAbility, getAuthAbility } from "@nest-boot/auth";

import type { MastraAuthorizePredicate } from "../types/mastra-authorize-predicate.type.js";
import { isPermissionDenialError } from "./is-permission-denial-error.util.js";

/**
 * Evaluates remaining `@MastraAuthorize(...)` predicates starting at `startIndex`, staying
 * synchronous unless a predicate returns a `Promise`.
 * Re-reads the active `AuthAbility` after any awaited predicate so identity changes take effect.
 * @param effectiveTarget - Unwrapped primitive instance
 * @param ability - Active `AuthAbility` for the current request context
 * @param predicates - Class-level `@MastraAuthorize` predicates in declaration order
 * @param startIndex - Index of first predicate to evaluate
 * @param options - Discovery call options
 * @returns `boolean` when synchronous, or `Promise<boolean>` when an async predicate is encountered
 */
export function evaluateMastraAuthorizeRequirementsFrom(
  effectiveTarget: object,
  ability: AuthAbility,
  predicates: MastraAuthorizePredicate[],
  startIndex: number,
  options: unknown,
): boolean | Promise<boolean> {
  for (let i = startIndex; i < predicates.length; i++) {
    const predicate = predicates[i];
    let maybeAllowed: boolean | Promise<boolean>;
    try {
      maybeAllowed = predicate(
        { ability, instance: effectiveTarget },
        options ?? {},
      );
    } catch (error) {
      if (isPermissionDenialError(error)) {
        return false;
      }
      throw error;
    }

    if (isPromise(maybeAllowed)) {
      return maybeAllowed.then(
        (allowed) => {
          if (!allowed) {
            return false;
          }
          let currentAbility: AuthAbility;
          try {
            currentAbility = getAuthAbility();
          } catch (error) {
            if (isPermissionDenialError(error)) {
              return false;
            }
            throw error;
          }
          return evaluateMastraAuthorizeRequirementsFrom(
            effectiveTarget,
            currentAbility,
            predicates,
            i + 1,
            options,
          );
        },
        (error: unknown) => {
          if (isPermissionDenialError(error)) {
            return false;
          }
          throw error;
        },
      );
    }

    if (!maybeAllowed) {
      return false;
    }
  }

  return true;
}
